package com.johnny.hotel.finance;

import com.johnny.hotel.booking.deposit.DepositLedgerRules;
import com.johnny.hotel.wallet.RefundVO;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class FinanceDetailModels {
    private FinanceDetailModels() {}

    public record BookingDetail(
            Long bookingId, Integer status, String reservationSource,
            LocalDate checkInDate, LocalDate checkOutDate,
            BigDecimal contractAmount, String currency,
            Long policyId, String policyName, Long policyVersion,
            Long depositAccountId, DepositLedgerRules.Balance depositBalance,
            List<DepositPaymentFact> depositPayments, List<DepositTransferFact> transfers,
            List<DepositRefundFact> depositRefunds, List<DepositSettlementFact> settlements,
            Long stayId, Long folioId) {}

    public record FolioDetail(
            Long folioId, Long stayId, Long bookingId, Integer status,
            String currency, BigDecimal totalAmount, BigDecimal paidAmount,
            BigDecimal refundedAmount, BigDecimal arTransferredAmount,
            BigDecimal balanceAmount, LocalDateTime closedTime,
            List<ChargeFact> charges, List<PaymentFact> payments,
            List<RefundVO> refunds, List<ArFact> arEntries,
            List<TransactionFact> transactions) {}

    public record DepositPaymentFact(Long id, BigDecimal amount, String paymentMethod,
                                     LocalDateTime receivedTime, LocalDate businessDate) {}
    public record DepositTransferFact(Long id, Long folioId, Long stayId,
                                      BigDecimal amount, LocalDate businessDate) {}
    public record DepositRefundFact(Long id, BigDecimal amount, Integer status,
                                    String reason, LocalDateTime createTime) {}
    public record DepositSettlementFact(Long id, String kind, BigDecimal amount,
                                        Integer status, LocalDateTime createTime) {}
    public record ChargeFact(Long id, String itemType, String description,
                             BigDecimal amount, LocalDate businessDate) {}
    public record PaymentFact(Long id, BigDecimal amount, String paymentMethod,
                              String status, LocalDate businessDate) {}
    public record ArFact(Long id, String entryType, BigDecimal amount,
                         String currency, LocalDate postingBusinessDate) {}
    public record TransactionFact(Long id, String direction, BigDecimal amount,
                                  String currency, String sourceType, LocalDate businessDate) {}
}
