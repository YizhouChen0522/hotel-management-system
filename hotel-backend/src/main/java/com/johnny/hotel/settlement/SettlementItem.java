package com.johnny.hotel.settlement;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.*;
import java.math.*;
import java.time.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementItem {
    private Long id, batchId, sourceId;
    private String sourceType, providerPaymentId, direction, currency, status, exceptionReason;
    private BigDecimal grossAmount, feeAmount, netAmount;
    private LocalDateTime providerOccurredAt, createTime;

    @JsonProperty("exceptionReasonCode")
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public String getExceptionReasonCode() {
        return SettlementReasonCatalog.codeFor(exceptionReason);
    }
}
