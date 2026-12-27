package com.johnny.hotel.reservation;

import com.johnny.hotel.booking.deposit.*;
import com.johnny.hotel.entity.*;
import com.johnny.hotel.enums.*;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.mapper.*;
import com.johnny.hotel.stay.StayMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import static com.johnny.hotel.service.support.BillingRules.*;

@Service @RequiredArgsConstructor
public class ReservationLifecycleService {
    private final BookingMapper bookings;
    private final RoomMapper rooms;
    private final StayMapper stays;
    private final DepositMapper deposits;
    private final ReservationLifecycleMapper facts;
    private final ReservationPolicyService policies;
    private final GuestAccess access;
    private final SysAuditLogMapper audits;
    private final Clock clock;
    private final com.johnny.hotel.businessdate.BusinessDateService businessDates;
    private final com.johnny.hotel.group.GroupSlotService groupSlots;
    private final com.johnny.hotel.wallet.WalletMapper wallets;
    private final com.johnny.hotel.wallet.DepositRefundPosting walletRefunds;
    private final com.johnny.hotel.payment.PaymentCoreMapper transactionRecords;
    private final com.johnny.hotel.cashier.CashierPostingService cashPosting;
    private final com.johnny.hotel.cashier.CashierMapper cashierFacts;

    private String reason(String value){require(value!=null&&!value.isBlank()&&value.length()<=500,"Reason is required (500 characters maximum)");return value.trim();}
    private void hotel(Long actor){access.employee(actor);}
    private DepositLedgerRules.Balance balance(DepositAccount a){return DepositLedgerRules.balance(
            deposits.payments(a.getId()),deposits.refunds(a.getId()),deposits.transfers(a.getId()),deposits.settlements(a.getId()));}
    private DepositAccount account(Booking b){var value=deposits.byBooking(b.getId());return value==null?null:deposits.lock(value.getId());}
    private void settle(DepositAccount a,Booking b,String kind,BigDecimal amount,Long actor,String key,LocalDate businessDate){
        if(amount.signum()==0)return;
        one(deposits.insertSettlement(DepositSettlement.builder().accountId(a.getId()).bookingId(b.getId()).kind(kind)
                .amount(amount).status("FORFEIT".equals(kind)?1:0).eventKey(key).createdBy(actor).businessDate("FORFEIT".equals(kind)?businessDate:null).build()));
    }
    private void release(Booking b){
        if(b.getStatus()!=BookingStatus.APPROVED.getCode())return;
        var room=rooms.selectByIdForUpdate(b.getReservedRoomId());require(room!=null,"Reserved room is missing");
        if(room.getStatus()==RoomStatus.BOOKED.getCode()&&!bookings.hasOtherApprovedReservation(room.getId(),b.getId()))
            one(rooms.transitionStatus(room.getId(),RoomStatus.BOOKED.getCode(),RoomStatus.AVAILABLE.getCode()));
    }
    private void audit(Booking b,Long actor,String action){one(audits.insert(SysAuditLog.builder().operatorId(actor)
            .targetUserId(b.getUserId()).action(action).detail("Reservation "+b.getId()).build()));}

    @Transactional public ReservationCancellation cancel(Long bookingId,Long actor,String initiator,String explanation){
        var roles=access.activeRoles(actor);
        require(Set.of("CUSTOMER","HOTEL").contains(initiator),"Invalid cancellation initiator");
        var b=bookings.selectByIdForUpdate(bookingId);if(b==null)throw new BusinessException(404,"BOOKING_NOT_FOUND","Reservation not found");
        boolean customer=roles.equals(Set.of("CUSTOMER"));
        if(customer){if(!actor.equals(b.getUserId()))throw new BusinessException(404,"BOOKING_NOT_FOUND","Reservation not found");require("CUSTOMER".equals(initiator),"Customer cannot act for the hotel");}
        else hotel(actor);
        var prior=facts.cancellation(bookingId);
        if(prior!=null){require(prior.getInitiator().equals(initiator),"Cancellation was already recorded with another initiator");return prior;}
        require(b.getStatus()==BookingStatus.PENDING.getCode()||b.getStatus()==BookingStatus.APPROVED.getCode(),"BOOKING_CANCELLATION_STATE","Only pending or approved reservations can be cancelled");
        require(stays.lockByBooking(bookingId)==null,"BOOKING_ALREADY_CHECKED_IN","Reservation already converted to a Stay");
        String why=reason(explanation);
        release(b);
        var a=account(b);
        var money=a==null?null:balance(a);
        BigDecimal before=money==null?BigDecimal.ZERO.setScale(2):money.balance();
        BigDecimal available=money==null?BigDecimal.ZERO.setScale(2):money.available();
        var businessDate=businessDates.postingDate();
        int lead=(int)Math.max(0,ChronoUnit.DAYS.between(businessDate,b.getCheckInDate()));
        BigDecimal percent=null, refund=BigDecimal.ZERO.setScale(2);
        if("HOTEL".equals(initiator))refund=available;
        else if(b.getReservationPolicyId()!=null){
            percent=policies.percent(b.getReservationPolicyId(),lead);
            var target=(money==null?BigDecimal.ZERO:money.received()).multiply(percent).divide(new BigDecimal("100"),2,RoundingMode.HALF_UP);
            BigDecimal already=money==null?BigDecimal.ZERO:money.refunded().add(money.externalRefunded()).add(money.pendingRefund());
            refund=target.subtract(already).max(BigDecimal.ZERO).min(available).setScale(2);
        }else require(available.signum()==0,"BOOKING_CANCELLATION_POLICY_REQUIRED","Legacy reservation with deposit requires an explicit cancellation policy decision");
        var forfeit=available.subtract(refund).setScale(2);
        if(a!=null){settle(a,b,"REFUND",refund,actor,"cancel-refund:"+bookingId,businessDate);settle(a,b,"FORFEIT",forfeit,actor,"cancel-forfeit:"+bookingId,businessDate);}
        groupSlots.returnAfterCancellation(b);
        one(bookings.transitionStatus(bookingId,b.getStatus(),BookingStatus.CANCELLED.getCode()));
        var fact=ReservationCancellation.builder().bookingId(bookingId).initiator(initiator).operatorUserId(actor).reason(why)
                .policyId(b.getReservationPolicyId()).leadDays(lead).refundPercent(percent).depositBefore(before)
                .refundObligation(refund).forfeitedAmount(forfeit).build();
        one(facts.insertCancellation(fact));audit(b,actor,"CANCEL_RESERVATION");return facts.cancellation(bookingId);
    }

    /**
     * Reject a pending reservation and reserve its refundable deposit in the same transaction.
     * A second call repairs a historical rejected reservation that has no termination fact yet.
     */
    @Transactional
    public ReservationCancellation reject(Long bookingId, Long actor) {
        hotel(actor);
        var booking = bookings.selectByIdForUpdate(bookingId);
        require(booking != null, "Reservation not found");
        boolean historical = booking.getStatus() == BookingStatus.REJECTED_BY_STAFF.getCode();
        require(historical || booking.getStatus() == BookingStatus.PENDING.getCode(),
                "Only pending or historically rejected reservations can be rejected");

        var previous = facts.lockCancellation(bookingId);
        if (previous != null) {
            require(historical && "HOTEL".equals(previous.getInitiator()),
                    "Reservation already has a different termination fact");
            return previous;
        }
        require(stays.lockByBooking(bookingId) == null, "Reservation already converted to a Stay");

        var deposit = account(booking);
        var balance = deposit == null ? null : balance(deposit);
        BigDecimal before = balance == null ? BigDecimal.ZERO.setScale(2) : balance.balance();
        BigDecimal refundable = balance == null ? BigDecimal.ZERO.setScale(2) : balance.available();
        if (balance != null) {
            require(balance.pendingRefund().signum() == 0,
                    "BOOKING_PENDING_DEPOSIT_REFUND",
                    "Resolve existing deposit refund requests before rejecting the reservation");
        }
        var businessDate = businessDates.postingDate();
        if (refundable.signum() > 0) {
            require(deposit != null, "Funded reservation is missing its deposit account");
            var receipts = deposits.payments(deposit.getId());
            require(receipts.size() == 1
                            && receipts.get(0).getAmount().compareTo(refundable) >= 0
                            && Set.of("WALLET", "CASH", "MOCK")
                                    .contains(receipts.get(0).getPaymentMethod()),
                    "DEPOSIT_SOURCE_UNVERIFIED",
                    "Original deposit source cannot be assigned to a supported refund channel");
            requireRejectSource(booking, deposit, receipts.get(0));
            settle(deposit, booking, "REFUND", refundable, actor,
                    "reject-refund:" + bookingId, businessDate);
        }

        groupSlots.returnAfterCancellation(booking);
        if (!historical) {
            one(bookings.transitionStatus(bookingId, BookingStatus.PENDING.getCode(),
                    BookingStatus.REJECTED_BY_STAFF.getCode()));
        }
        var fact = ReservationCancellation.builder()
                .bookingId(bookingId)
                .initiator("HOTEL")
                .operatorUserId(actor)
                .reason(historical ? "Reconcile historical hotel rejection" : "Hotel rejected reservation")
                .policyId(booking.getReservationPolicyId())
                .leadDays((int) Math.max(0, ChronoUnit.DAYS.between(
                        businessDate, booking.getCheckInDate())))
                .depositBefore(before)
                .refundObligation(refundable)
                .forfeitedAmount(BigDecimal.ZERO.setScale(2))
                .build();
        one(facts.insertCancellation(fact));
        audit(booking, actor, historical ? "RECONCILE_REJECTED_BOOKING" : "REJECT_BOOKING");
        return facts.cancellation(bookingId);
    }

    private void requireRejectSource(Booking booking, DepositAccount deposit, DepositPayment receipt) {
        if ("WALLET".equals(receipt.getPaymentMethod())) {
            var wallet = booking.getUserId() == null ? null : wallets.byUser(booking.getUserId());
            var debit = wallets.bySource("DEPOSIT_PAYMENT", receipt.getId());
            require(wallet != null && wallet.getCurrency().equals(deposit.getCurrency())
                            && debit != null && debit.getWalletId().equals(wallet.getId())
                            && debit.getAmount().compareTo(receipt.getAmount().negate()) == 0,
                    "DEPOSIT_WALLET_PAYMENT_UNVERIFIED",
                    "Original wallet deposit payment cannot be verified");
            return;
        }
        if ("MOCK".equals(receipt.getPaymentMethod())) {
            Long attemptId;
            try {
                attemptId = Long.valueOf(receipt.getReferenceNo());
            } catch (NumberFormatException invalid) {
                throw new BusinessException(409, "Original provider attempt reference is missing");
            }
            var attempt = transactionRecords.attempt(attemptId);
            require(attempt != null && "SUCCEEDED".equals(attempt.getStatus())
                            && "COMPLETED".equals(attempt.getFulfillmentStatus())
                            && booking.getId().equals(attempt.getBookingId())
                            && "MOCK".equals(attempt.getProvider())
                            && attempt.getProviderPaymentId() != null
                            && attempt.getAmount().compareTo(receipt.getAmount()) == 0
                            && attempt.getCurrency().equals(deposit.getCurrency()),
                    "DEPOSIT_PROVIDER_PAYMENT_UNVERIFIED",
                    "Original trusted provider deposit payment cannot be verified");
        }
    }

    @Transactional public ReservationNoShow noShow(Long bookingId,Long operator,String note){return noShowInternal(bookingId,operator,note,null);}
    @Transactional public ReservationNoShow noShowForNightAudit(Long bookingId,Long operator,String note,LocalDate closingDate){return noShowInternal(bookingId,operator,note,closingDate);}
    private ReservationNoShow noShowInternal(Long bookingId,Long operator,String note,LocalDate closingDate){
        hotel(operator);
        var b=bookings.selectByIdForUpdate(bookingId);if(b==null)throw new BusinessException(404,"Reservation not found");
        var prior=facts.noShow(bookingId);if(prior!=null)return prior;
        require(b.getStatus()==BookingStatus.APPROVED.getCode()&&b.getCheckInDate().isBefore(LocalDate.now(clock)),
                "No-show requires an expired approved arrival");
        require(stays.lockByBooking(bookingId)==null,"Reservation already converted to a Stay");
        String why=reason(note);
        release(b);
        var a=account(b);var money=a==null?null:balance(a);
        require(money==null||money.pendingRefund().signum()==0,"Resolve pending deposit refunds before no-show");
        var before=money==null?BigDecimal.ZERO.setScale(2):money.balance();
        var forfeit=money==null?BigDecimal.ZERO.setScale(2):money.available();
        var businessDate=closingDate==null?businessDates.postingDate():businessDates.closingPostingDate(closingDate);
        if(a!=null)settle(a,b,"FORFEIT",forfeit,operator,"no-show-forfeit:"+bookingId,businessDate);
        one(bookings.transitionStatus(bookingId,b.getStatus(),BookingStatus.NO_SHOW.getCode()));
        var fact=ReservationNoShow.builder().bookingId(bookingId).operatorUserId(operator).policyId(b.getReservationPolicyId())
                .reason(why).depositBefore(before).forfeitedAmount(forfeit).build();
        one(facts.insertNoShow(fact));audit(b,operator,"MARK_NO_SHOW");return facts.noShow(bookingId);
    }

    @Transactional public DepositSettlement confirmExternalRefund(Long bookingId,Long settlementId,Long actor,String externalReference){
        var roles=access.activeRoles(actor);
        require(!roles.contains("HR_ADMIN")&&!roles.contains("CUSTOMER")&&roles.stream().anyMatch(Set.of("FINANCE","MANAGER","OWNER","SUPER_ADMIN")::contains),"Refund confirmation requires finance authority");
        String ref=reason(externalReference);require(ref.length()<=100,"External reference is too long");
        var b=bookings.selectByIdForUpdate(bookingId);require(b!=null,"Reservation not found");
        var a=account(b);require(a!=null,"Deposit account not found");
        var s=deposits.lockSettlement(settlementId);
        require(s!=null&&s.getAccountId().equals(a.getId())&&"REFUND".equals(s.getKind()),"Refund obligation not found");
        if(s.getStatus()==1){require(ref.equals(s.getExternalReference()),"External refund was already confirmed differently");return s;}
        throw new BusinessException(409, "REFUND_EXTERNAL_PROOF_REQUIRED",
                "External reference alone cannot prove a refund. Use a verified channel-specific settlement workflow");
    }

    @Transactional
    public DepositSettlement refundWalletSettlement(Long bookingId, Long settlementId, Long actor) {
        var roles = access.activeRoles(actor);
        require(!roles.contains("HR_ADMIN") && !roles.contains("CUSTOMER")
                && roles.stream().anyMatch(Set.of("FINANCE", "MANAGER", "OWNER", "SUPER_ADMIN")::contains),
                "REFUND_FINANCE_AUTHORITY",
                "Wallet settlement requires finance authority");
        var booking = bookings.selectByIdForUpdate(bookingId);
        require(booking != null && booking.getUserId() != null, "Customer booking not found");
        require(ReservationRefundAuthority.hasRecordedExit(booking, facts.cancellation(bookingId)),
                "REFUND_CANCELLATION_REQUIRED",
                "Refund requires a recorded reservation cancellation");
        var deposit = account(booking);
        require(deposit != null, "Deposit account not found");
        var settlement = deposits.lockSettlement(settlementId);
        require(settlement != null && settlement.getAccountId().equals(deposit.getId())
                && "REFUND".equals(settlement.getKind()), "REFUND_OBLIGATION_MISSING", "Refund obligation not found");
        if (settlement.getStatus() == 1) {
            var prior = deposits.refundBySettlement(settlementId);
            var credit = prior == null ? null : wallets.bySource("DEPOSIT_REFUND", prior.getId());
            require(prior != null && prior.getStatus() == 1
                    && prior.getAccountId().equals(deposit.getId())
                    && prior.getAmount().compareTo(settlement.getAmount()) == 0
                    && credit != null && credit.getWalletId().equals(prior.getWalletId())
                    && credit.getAmount().compareTo(prior.getAmount()) == 0,
                    "Settlement was completed by another channel");
            return settlement;
        }
        require(!actor.equals(settlement.getCreatedBy()), "Cannot approve your own refund obligation");
        var receipts = deposits.payments(deposit.getId());
        require(receipts.size() == 1 && "WALLET".equals(receipts.get(0).getPaymentMethod()),
                "Wallet settlement requires one verified wallet receipt");
        var receipt = receipts.get(0);
        var wallet = wallets.byUser(booking.getUserId());
        var debit = wallets.bySource("DEPOSIT_PAYMENT", receipt.getId());
        require(wallet != null && wallet.getCurrency().equals(deposit.getCurrency())
                && debit != null && debit.getWalletId().equals(wallet.getId())
                && debit.getAmount().compareTo(receipt.getAmount().negate()) == 0,
                "Original wallet payment cannot be verified");
        require(settlement.getAmount().compareTo(receipt.getAmount()) <= 0,
                "Refund exceeds original wallet payment");
        balance(deposit);
        var refund = DepositRefund.builder().accountId(deposit.getId())
                .settlementId(settlementId).receiptId(receipt.getId())
                .userId(booking.getUserId()).walletId(wallet.getId())
                .currency(deposit.getCurrency()).amount(settlement.getAmount()).status(0)
                .requestKey("settlement_" + settlementId).reason("Reservation cancellation settlement")
                .requestedBy(booking.getUserId()).build();
        one(deposits.requestRefund(refund));
        walletRefunds.creditSettlement(refund, actor);
        var businessDate = businessDates.postingDate();
        one(deposits.processRefund(refund.getId(), 1, actor, "settlement_" + settlementId,
                "Wallet settlement refund", businessDate));
        one(deposits.completeWalletSettlement(settlementId, actor, businessDate));
        one(transactionRecords.insertTransaction(com.johnny.hotel.payment.HotelTransactionRecord.builder()
                .direction("INTERNAL_TRANSFER").amount(settlement.getAmount())
                .currency(deposit.getCurrency()).sourceType("DEPOSIT_SETTLEMENT_WALLET")
                .sourceId(settlementId).businessReferenceType("BOOKING")
                .businessReferenceId(bookingId).paymentMethod("WALLET").channel("HOTEL_WALLET")
                .initiatorType("HOTEL").operatorUserId(actor)
                .description("Deposit settlement returned to original customer wallet")
                .occurredAt(LocalDateTime.now(clock)).businessDate(businessDate).build()));
        audit(booking, actor, "DEPOSIT_WALLET_SETTLEMENT_REFUND");
        return deposits.settlement(settlementId);
    }

    @Transactional
    public DepositSettlement refundCashSettlement(Long bookingId, Long settlementId, Long actor) {
        var roles = access.activeRoles(actor);
        require(!roles.contains("HR_ADMIN") && !roles.contains("CUSTOMER")
                && roles.stream().anyMatch(Set.of("FINANCE", "MANAGER", "OWNER", "SUPER_ADMIN")::contains),
                "Cash settlement requires finance authority");
        var booking = bookings.selectByIdForUpdate(bookingId);
        require(booking != null, "Booking not found");
        require(ReservationRefundAuthority.hasRecordedExit(booking, facts.cancellation(bookingId)),
                "REFUND_CANCELLATION_REQUIRED",
                "Refund requires a recorded reservation cancellation");
        var deposit = account(booking);
        require(deposit != null, "Deposit account not found");
        var settlement = deposits.lockSettlement(settlementId);
        require(settlement != null && settlement.getAccountId().equals(deposit.getId())
                && "REFUND".equals(settlement.getKind()), "REFUND_OBLIGATION_MISSING", "Refund obligation not found");
        if (settlement.getStatus() == 1) {
            var movement = cashierFacts.lockMovementBySource("DEPOSIT_SETTLEMENT_CASH", settlementId);
            require(movement != null
                    && ("CASH_MOVEMENT:" + movement.getId()).equals(settlement.getExternalReference())
                    && "OUT".equals(movement.getDirection())
                    && "DEPOSIT_REFUND".equals(movement.getMovementType())
                    && movement.getAmount().compareTo(settlement.getAmount()) == 0
                    && movement.getCurrency().equals(deposit.getCurrency()),
                    "Settlement was completed by another channel");
            return settlement;
        }
        require(!actor.equals(settlement.getCreatedBy()), "Cannot approve your own refund obligation");
        var receipts = deposits.payments(deposit.getId());
        require(receipts.size() == 1 && "CASH".equals(receipts.get(0).getPaymentMethod())
                && settlement.getAmount().compareTo(receipts.get(0).getAmount()) <= 0,
                "Cash settlement requires one sufficient original cash receipt");
        var originalCash = cashierFacts.lockMovementBySource(
                "DEPOSIT_PAYMENT", receipts.get(0).getId());
        require(originalCash != null
                && "IN".equals(originalCash.getDirection())
                && "DEPOSIT_PAYMENT".equals(originalCash.getMovementType())
                && originalCash.getAmount().compareTo(receipts.get(0).getAmount()) == 0
                && originalCash.getCurrency().equals(deposit.getCurrency()),
                "Original cash deposit has no verified Cashier receipt");
        balance(deposit);
        var movement = cashPosting.post(actor, "OUT", "DEPOSIT_REFUND",
                settlement.getAmount(), deposit.getCurrency(), "DEPOSIT_SETTLEMENT_CASH",
                settlementId, "settlement-cash-" + settlementId,
                "Cash refund for reservation cancellation");
        var businessDate = businessDates.postingDate();
        one(deposits.completeCashSettlement(settlementId, actor, businessDate));
        one(transactionRecords.insertTransaction(com.johnny.hotel.payment.HotelTransactionRecord.builder()
                .direction("EXTERNAL_OUT").amount(settlement.getAmount())
                .currency(deposit.getCurrency()).sourceType("DEPOSIT_SETTLEMENT_CASH")
                .sourceId(settlementId).businessReferenceType("BOOKING")
                .businessReferenceId(bookingId).paymentMethod("CASH").channel("CASHIER")
                .initiatorType("HOTEL").operatorUserId(actor)
                .description("Cash deposit refund through cashier movement " + movement.getId())
                .occurredAt(LocalDateTime.now(clock)).businessDate(businessDate).build()));
        audit(booking, actor, "DEPOSIT_CASH_SETTLEMENT_REFUND");
        return deposits.settlement(settlementId);
    }


}
