package com.johnny.hotel.finance;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.enums.BookingStatus;
import com.johnny.hotel.finance.FinanceWorkbenchModels.*;
import com.johnny.hotel.pagination.PageResult;
import com.johnny.hotel.pagination.PaginationSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class FinanceWorkbenchService {
    private final FinanceWorkbenchMapper mapper;
    private final com.johnny.hotel.booking.deposit.DepositProviderRefundMapper providerRefunds;
    private final com.johnny.hotel.booking.deposit.DepositMapper depositFacts;
    private final com.johnny.hotel.mapper.BookingMapper bookings;
    private final com.johnny.hotel.reservation.ReservationLifecycleMapper cancellations;
    private final com.johnny.hotel.wallet.WalletMapper wallets;
    private final com.johnny.hotel.payment.PaymentCoreMapper payments;
    private final FinanceOperationsMapper operations;
    private final HotelTimeContextService time;
    private final PaginationSupport pages;

    public Overview overview() {
        var context = time.current();
        return new Overview(context.businessDate(), context.businessDateStatus(),
                mapper.pendingWalletRefunds(), mapper.pendingDepositRefunds(),
                mapper.pendingDepositSettlements(), mapper.outstandingFolios(),
                mapper.outstandingFolioBalances(), mapper.activeCashierShifts(),
                operations.exceptionCount(), mapper.recentMovements());
    }

    public PageResult<RefundRow> refunds(Integer status, String type, Integer page, Integer size) {
        if (status != null && !Set.of(0, 1, 2).contains(status)) {
            throw new BusinessException("Invalid refund status");
        }
        if (type != null && !Set.of("FOLIO_WALLET", "DEPOSIT_WALLET").contains(type)) {
            throw new BusinessException("Invalid refund type");
        }
        var window = pages.window(page, size, true);
        return pages.result(window,
                mapper.refunds(status, type, window.offset(), pages.limit(window)),
                mapper.refundCount(status, type));
    }

    public PageResult<DepositSettlementRow> pendingSettlements(Integer page, Integer size) {
        var window = pages.window(page, size, true);
        return pages.result(window,
                mapper.pendingSettlements(window.offset(), pages.limit(window)),
                mapper.pendingSettlementCount());
    }

    public PageResult<SettlementRow> settlements(Integer status, String kind,
                                                  Long bookingId, Integer page, Integer size) {
        if (status != null && !Set.of(0, 1).contains(status)) {
            throw new BusinessException("Invalid settlement status");
        }
        if (kind != null && !Set.of("REFUND", "FORFEIT").contains(kind)) {
            throw new BusinessException("Invalid settlement kind");
        }
        if (bookingId != null && bookingId < 1) {
            throw new BusinessException("Invalid booking ID");
        }
        var window = pages.window(page, size, true);
        return pages.result(window,
                mapper.settlementPage(status, kind, bookingId, window.offset(), pages.limit(window)),
                mapper.settlementCount(status, kind, bookingId));
    }

    public SettlementRow settlement(Long id) {
        var row = mapper.settlement(id);
        if (row == null) throw new BusinessException(404, "Deposit settlement not found");
        return row;
    }

    public ProviderRefundProgress providerRefund(Long settlementId) {
        settlement(settlementId);
        var operation = providerRefunds.bySettlement(settlementId);
        if (operation == null) return null;
        return new ProviderRefundProgress(operation.getId(), operation.getStatus(),
                operation.getMerchantRefundNo(), operation.getProviderRefundId(),
                operation.getAmount(), operation.getCurrency(),
                operation.getCreatedAt(), operation.getCompletedAt());
    }

    public SettlementRefundEligibility refundEligibility(Long settlementId) {
        var row = settlement(settlementId);
        if (!"REFUND".equals(row.kind()) || row.status() != 0) {
            return blocked("Settlement is not a pending refund obligation");
        }
        var receipts = depositFacts.paymentEvidence(row.accountId());
        if (receipts.size() != 1) {
            return blocked("Original funding is unknown or spans multiple receipts");
        }
        var booking = bookings.selectById(row.bookingId());
        if (booking == null || booking.getStatus() != BookingStatus.CANCELLED.getCode()
                || cancellations.cancellation(row.bookingId()) == null) {
            return blocked("Reservation cancellation fact is missing");
        }
        var receipt = receipts.get(0);
        if (row.amount().compareTo(receipt.getAmount()) > 0) {
            return blocked("Refund obligation exceeds the original receipt");
        }
        if ("WALLET".equals(receipt.getPaymentMethod())) {
            if (booking.getUserId() == null) {
                return blocked("Original customer wallet cannot be identified");
            }
            var wallet = wallets.byUser(booking.getUserId());
            var debit = wallets.bySource("DEPOSIT_PAYMENT", receipt.getId());
            if (wallet == null || wallet.getStatus() != 1
                    || !wallet.getCurrency().equals(row.currency())
                    || debit == null || !debit.getWalletId().equals(wallet.getId())
                    || debit.getAmount().compareTo(receipt.getAmount().negate()) != 0) {
                return blocked("Original wallet debit or beneficiary cannot be verified");
            }
            return new SettlementRefundEligibility("WALLET", true,
                    "Refund to the verified original customer wallet");
        }
        if ("CASH".equals(receipt.getPaymentMethod())) {
            return new SettlementRefundEligibility("CASH", true,
                    "An active cashier shift with sufficient expected cash is required");
        }
        if ("MOCK".equals(receipt.getPaymentMethod())) {
            Long attemptId;
            try {
                attemptId = Long.valueOf(receipt.getReferenceNo());
            } catch (NumberFormatException invalid) {
                return blocked("Original provider attempt reference is missing");
            }
            var attempt = payments.attempt(attemptId);
            if (attempt == null || !"SUCCEEDED".equals(attempt.getStatus())
                    || !"COMPLETED".equals(attempt.getFulfillmentStatus())
                    || !row.bookingId().equals(attempt.getBookingId())
                    || !"MOCK".equals(attempt.getProvider())
                    || attempt.getProviderPaymentId() == null
                    || attempt.getAmount().compareTo(receipt.getAmount()) != 0
                    || !attempt.getCurrency().equals(row.currency())) {
                return blocked("Original trusted provider payment cannot be verified");
            }
            return new SettlementRefundEligibility("MOCK", true,
                    "Start a pending refund and wait for the signed provider result");
        }
        return blocked("No trusted refund execution is available for the original channel");
    }

    private SettlementRefundEligibility blocked(String reason) {
        return new SettlementRefundEligibility("NONE", false, reason);
    }
}
