package com.johnny.hotel.finance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class FinanceWorkbenchModels {
    private FinanceWorkbenchModels() {}

    public record Overview(
            LocalDate businessDate,
            String businessDateStatus,
            long pendingWalletRefunds,
            long pendingDepositRefunds,
            long pendingDepositSettlements,
            long outstandingFolios,
            List<CurrencyTotal> outstandingFolioBalances,
            long activeCashierShifts,
            long financeExceptions,
            List<RecentMovement> recentMovements) {}

    public record RecentMovement(Long id, String direction, BigDecimal amount, String currency,
                                 String sourceType, Long sourceId, LocalDate businessDate,
                                 LocalDateTime occurredAt) {}

    public record CurrencyTotal(String currency, BigDecimal dueAmount, BigDecimal creditAmount) {}

    public record RefundRow(Long id, String type, Long folioId, Long bookingId,
                            BigDecimal amount, String currency, Integer status,
                            String destination, String reason, String processReason,
                            Long requestedBy, String requesterName, Long processedBy,
                            String processorName, LocalDateTime createTime,
                            LocalDateTime processedTime) {}

    public record DepositSettlementRow(Long id, Long bookingId, String kind,
                                       BigDecimal amount, Integer status,
                                       LocalDateTime createTime) {}

    public record SettlementRow(
            Long id, Long bookingId, Long accountId, String kind,
            BigDecimal amount, String currency, Integer status,
            String sourceChannels, String targetChannel,
            Long createdBy, Long processedBy, String externalReference,
            LocalDate businessDate, LocalDateTime createTime,
            LocalDateTime processedTime, String cancellationReason) {}

    public record ProviderRefundProgress(Long id, String status,
                                         String merchantRefundNo, String providerRefundId,
                                         BigDecimal amount, String currency,
                                         LocalDateTime createdAt, LocalDateTime completedAt) {}

    public record SettlementRefundEligibility(String action, boolean eligible,
                                              String reason) {}
}
