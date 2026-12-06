package com.johnny.hotel.finance;

import com.johnny.hotel.booking.deposit.DepositLedgerRules;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.finance.FinanceDetailModels.BookingDetail;
import com.johnny.hotel.finance.FinanceDetailModels.FolioDetail;
import com.johnny.hotel.finance.FinanceDetailModels.*;
import com.johnny.hotel.enums.RefundStatus;
import com.johnny.hotel.wallet.RefundVO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class FinanceDetailService {
    private final FinanceDetailMapper mapper;

    public BookingDetail booking(Long id) {
        var booking = mapper.booking(id);
        if (booking == null) throw new BusinessException(404, "Booking not found");
        var price = mapper.activePrice(id);
        var policy = booking.getReservationPolicyId() == null
                ? null : mapper.policy(booking.getReservationPolicyId());
        var account = mapper.deposit(id);
        var payments = account == null ? List.<com.johnny.hotel.booking.deposit.DepositPayment>of()
                : mapper.depositPayments(account.getId());
        var transfers = account == null ? List.<com.johnny.hotel.booking.deposit.DepositTransfer>of()
                : mapper.transfers(account.getId());
        var refunds = account == null ? List.<com.johnny.hotel.booking.deposit.DepositRefund>of()
                : mapper.depositRefunds(account.getId());
        var settlements = account == null ? List.<com.johnny.hotel.booking.deposit.DepositSettlement>of()
                : mapper.settlements(account.getId());
        var balance = account == null ? null
                : DepositLedgerRules.balance(payments, refunds, transfers, settlements);
        var stay = mapper.stay(id);
        var folio = mapper.folioByBooking(id);
        return new BookingDetail(id, booking.getStatus(), booking.getReservationSource(),
                booking.getCheckInDate(), booking.getCheckOutDate(), booking.getTotalPrice(),
                price != null ? price.getCurrency() : account != null ? account.getCurrency() : null,
                booking.getReservationPolicyId(), policy == null ? null : policy.getName(),
                policy == null ? null : policy.getVersionNo(), account == null ? null : account.getId(),
                balance,
                payments.stream().map(payment -> new DepositPaymentFact(
                        payment.getId(), payment.getAmount(), payment.getPaymentMethod(),
                        payment.getReceivedTime(), payment.getBusinessDate())).toList(),
                transfers.stream().map(transfer -> new DepositTransferFact(
                        transfer.getId(), transfer.getFolioId(), transfer.getStayId(),
                        transfer.getAmount(), transfer.getBusinessDate())).toList(),
                refunds.stream().map(refund -> new DepositRefundFact(
                        refund.getId(), refund.getAmount(), refund.getStatus(),
                        refund.getReason(), refund.getCreateTime())).toList(),
                settlements.stream().map(settlement -> new DepositSettlementFact(
                        settlement.getId(), settlement.getKind(), settlement.getAmount(),
                        settlement.getStatus(), settlement.getCreateTime())).toList(),
                stay == null ? null : stay.getId(), folio == null ? null : folio.getId());
    }

    public FolioDetail folio(Long id) {
        var folio = mapper.folio(id);
        if (folio == null) throw new BusinessException(404, "Folio not found");
        return new FolioDetail(folio.getId(), folio.getStayId(), folio.getBookingId(),
                folio.getStatus(), folio.getCurrency(), folio.getTotalAmount(),
                folio.getPaidAmount(), folio.getRefundedAmount(),
                folio.getArTransferredAmount(), folio.getBalanceAmount(),
                folio.getClosedTime(),
                mapper.charges(id).stream().map(item -> new ChargeFact(
                        item.getId(), item.getItemType(), item.getDescription(),
                        item.getAmount(), item.getBusinessDate())).toList(),
                mapper.payments(id).stream().map(payment -> new PaymentFact(
                        payment.getId(), payment.getAmount(), payment.getPaymentMethod(),
                        payment.getStatus(), payment.getBusinessDate())).toList(),
                mapper.refunds(id).stream().map(refund -> new RefundVO(
                        refund.getId(), refund.getFolioId(), refund.getAmount(),
                        refund.getCurrency(), RefundStatus.fromCode(refund.getStatus()),
                        refund.getDestination(), refund.getReason(), refund.getProcessReason(),
                        refund.getCreateTime(), refund.getProcessedTime())).toList(),
                mapper.arEntries(id).stream().map(entry -> new ArFact(
                        entry.getId(), entry.getEntryType(), entry.getAmount(),
                        entry.getCurrency(), entry.getPostingBusinessDate())).toList(),
                mapper.transactions(id).stream().map(transaction -> new TransactionFact(
                        transaction.getId(), transaction.getDirection(), transaction.getAmount(),
                        transaction.getCurrency(), transaction.getSourceType(),
                        transaction.getBusinessDate())).toList());
    }
}
