package com.johnny.hotel.booking.deposit;

import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalDate;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class DepositRefund {
    private Long id;
    private Long accountId;
    private Long settlementId;
    private Long receiptId;
    private Long userId;
    private Long walletId;
    private String currency;
    private BigDecimal amount;
    private Integer status;
    private String requestKey;
    private String reason;
    private Long requestedBy;
    private Long processedBy;
    private String processKey;
    private String processReason;
    private LocalDateTime createTime;
    private LocalDateTime processedTime;
    private LocalDate businessDate;
}
