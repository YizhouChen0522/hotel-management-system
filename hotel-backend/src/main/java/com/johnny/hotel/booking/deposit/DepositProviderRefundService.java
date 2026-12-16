package com.johnny.hotel.booking.deposit;

import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.mapper.BookingMapper;
import com.johnny.hotel.reservation.ReservationLifecycleMapper;
import com.johnny.hotel.reservation.ReservationRefundAuthority;
import com.johnny.hotel.payment.HotelTransactionRecord;
import com.johnny.hotel.payment.PaymentCoreMapper;
import com.johnny.hotel.payment.RawPaymentWebhook;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Set;

import static com.johnny.hotel.service.support.BillingRules.one;
import static com.johnny.hotel.service.support.BillingRules.require;

@Service
@RequiredArgsConstructor
public class DepositProviderRefundService {
    private final BookingMapper bookings;
    private final ReservationLifecycleMapper lifecycle;
    private final DepositMapper deposits;
    private final DepositProviderRefundMapper refunds;
    private final PaymentCoreMapper payments;
    private final GuestAccess access;
    private final BusinessDateService businessDates;
    private final Clock clock;
    private final MockDepositRefundVerifier mockVerifier;

    @Transactional
    public DepositProviderRefundOperation startMock(Long bookingId, Long settlementId, Long actor) {
        authorize(actor);
        var booking = bookings.selectByIdForUpdate(bookingId);
        require(booking != null, "Booking not found");
        require(ReservationRefundAuthority.hasRecordedExit(
                        booking, lifecycle.cancellation(bookingId)),
                "Refund requires a recorded reservation cancellation");
        var account = deposits.byBooking(bookingId);
        require(account != null, "Deposit account not found");
        deposits.lock(account.getId());
        var settlement = deposits.lockSettlement(settlementId);
        require(settlement != null && settlement.getAccountId().equals(account.getId())
                && "REFUND".equals(settlement.getKind()), "Refund obligation not found");
        require(!actor.equals(settlement.getCreatedBy()), "Cannot approve your own refund obligation");
        var previous = refunds.bySettlement(settlementId);
        if (previous != null && !"FAILED".equals(previous.getStatus())) {
            return previous;
        }
        require(settlement.getStatus() == 0, "Refund obligation is already resolved");
        var receipts = deposits.payments(account.getId());
        require(receipts.size() == 1 && "MOCK".equals(receipts.get(0).getPaymentMethod()),
                "Provider refund requires one verified MOCK receipt");
        var receipt = receipts.get(0);
        require(settlement.getAmount().compareTo(receipt.getAmount()) <= 0,
                "Refund exceeds original provider payment");
        long attemptId;
        try {
            attemptId = Long.parseLong(receipt.getReferenceNo());
        } catch (NumberFormatException invalid) {
            throw new BusinessException(409, "Original provider payment reference is missing");
        }
        var attempt = payments.attempt(attemptId);
        require(attempt != null && "SUCCEEDED".equals(attempt.getStatus())
                && "COMPLETED".equals(attempt.getFulfillmentStatus())
                && bookingId.equals(attempt.getBookingId())
                && "MOCK".equals(attempt.getProvider())
                && attempt.getProviderPaymentId() != null
                && attempt.getAmount().compareTo(receipt.getAmount()) == 0
                && attempt.getCurrency().equals(account.getCurrency()),
                "Original provider payment cannot be verified");
        DepositLedgerRules.balance(receipts, deposits.refunds(account.getId()),
                deposits.transfers(account.getId()), deposits.settlements(account.getId()));
        var operation = new DepositProviderRefundOperation();
        operation.setSettlementId(settlementId);
        operation.setDepositPaymentId(receipt.getId());
        operation.setPaymentAttemptId(attempt.getId());
        operation.setProvider("MOCK");
        operation.setMerchantRefundNo("DRF-" + settlementId + "-" + (previous == null ? 1 : previous.getId() + 1));
        operation.setOriginalProviderPaymentId(attempt.getProviderPaymentId());
        operation.setAmount(settlement.getAmount());
        operation.setCurrency(account.getCurrency());
        operation.setStatus("PENDING");
        operation.setInitiatedBy(actor);
        one(refunds.insert(operation));
        return operation;
    }

    @Transactional
    public DepositProviderRefundOperation receiveMock(RawPaymentWebhook webhook) {
        var event = mockVerifier.verify(webhook);
        var known = refunds.byMerchant(event.merchantRefundNo());
        require(known != null, "Unknown provider refund operation");
        var settlement = deposits.settlement(known.getSettlementId());
        require(settlement != null, "Refund obligation not found");
        var booking = bookings.selectByIdForUpdate(settlement.getBookingId());
        require(booking != null, "Booking not found");
        var account = deposits.byBooking(booking.getId());
        require(account != null, "Deposit account not found");
        deposits.lock(account.getId());
        settlement = deposits.lockSettlement(settlement.getId());
        var operation = refunds.lock(known.getId());
        require(operation != null && operation.getSettlementId().equals(settlement.getId())
                && operation.getDepositPaymentId().equals(known.getDepositPaymentId())
                && operation.getOriginalProviderPaymentId().equals(event.originalProviderPaymentId())
                && operation.getAmount().compareTo(event.amount()) == 0
                && operation.getCurrency().equals(event.currency()),
                "Provider refund facts do not match original payment");
        refunds.ensureEvent("MOCK", event.providerEventId(), operation.getId(),
                event.payloadHash(), event.status());
        String oldHash = refunds.lockEventHash("MOCK", event.providerEventId());
        require(event.payloadHash().equals(oldHash), "Provider refund event ID was reused");
        if (!"PENDING".equals(operation.getStatus())) {
            require(operation.getStatus().equals(event.status())
                    && operation.getProviderRefundId().equals(event.providerRefundId()),
                    "Provider refund was already resolved differently");
            return operation;
        }
        require(settlement.getStatus() == 0, "Refund obligation is already resolved");
        one(refunds.finish(operation.getId(), event.status(), event.providerRefundId()));
        if ("SUCCEEDED".equals(event.status())) {
            var businessDate = businessDates.postingDate();
            one(deposits.completeProviderSettlement(settlement.getId(), operation.getInitiatedBy(), businessDate));
            one(payments.insertTransaction(HotelTransactionRecord.builder()
                    .direction("EXTERNAL_OUT").amount(operation.getAmount())
                    .currency(operation.getCurrency()).sourceType("DEPOSIT_SETTLEMENT_PROVIDER")
                    .sourceId(settlement.getId()).businessReferenceType("BOOKING")
                    .businessReferenceId(booking.getId()).paymentMethod("MOCK")
                    .channel("PAYMENT_PROVIDER").provider("MOCK")
                    .providerTransactionId(event.providerRefundId())
                    .initiatorType("HOTEL").operatorUserId(operation.getInitiatedBy())
                    .description("Verified MOCK deposit provider refund")
                    .occurredAt(LocalDateTime.now(clock)).businessDate(businessDate).build()));
        }
        return refunds.lock(operation.getId());
    }

    private void authorize(Long actor) {
        var roles = access.activeRoles(actor);
        require(!roles.contains("HR_ADMIN") && !roles.contains("CUSTOMER")
                && roles.stream().anyMatch(Set.of("FINANCE", "MANAGER", "OWNER", "SUPER_ADMIN")::contains),
                "Provider refund requires finance authority");
    }
}
