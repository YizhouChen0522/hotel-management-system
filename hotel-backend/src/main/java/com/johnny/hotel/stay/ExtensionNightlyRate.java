package com.johnny.hotel.stay;

import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExtensionNightlyRate {
    private Long id;
    private Long adjustmentId;
    private Long stayId;
    private Long roomTypeId;
    private LocalDate stayDate;
    private BigDecimal rateAmount;
    private String rateSource;
    private String currency;
    private Long dynamicPolicyId;
    private Integer dynamicPolicyVersion;
    private Long manualOverrideId;
    private String manualOverrideType;
    private BigDecimal manualOverrideValue;
    private String manualOverrideReason;
    private Long manualOverrideOperatorId;
}
