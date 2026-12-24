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
public class SettlementBatch {
    private Long id, importedBy;
    private String provider, providerBatchId, currency, status, reconciliationStatus, exceptionReason;
    private BigDecimal declaredGross, declaredFee, declaredNet, calculatedGross, calculatedFee, calculatedNet;
    private LocalDate postingBusinessDate;
    private LocalDateTime periodStart, periodEnd, providerCreatedAt, providerSettledAt, createTime, updateTime;

    @JsonProperty("exceptionReasonCode")
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public String getExceptionReasonCode() {
        return SettlementReasonCatalog.codeFor(exceptionReason);
    }
}
