package com.johnny.hotel.booking.deposit;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class DepositProviderRefundOperation {
    private Long id;
    private Long settlementId;
    private Long depositPaymentId;
    private Long paymentAttemptId;
    private String provider;
    private String merchantRefundNo;
    private String providerRefundId;
    private String originalProviderPaymentId;
    private BigDecimal amount;
    private String currency;
    private String status;
    private Long initiatedBy;
    private LocalDateTime createdAt;
    private LocalDateTime completedAt;
}
