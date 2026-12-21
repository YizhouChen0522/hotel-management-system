package com.johnny.hotel.pricing;

import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Builder;
import lombok.Value;

@Value
@Builder
public class PricingDecision {
    LocalDate stayDate;
    Long roomTypeId;
    BigDecimal baseRate;
    BigDecimal propertyOccupancy;
    Integer sellableRoomCount;
    Integer committedRoomCount;
    Integer leadDays;
    Long dynamicPolicyId;
    Integer dynamicPolicyVersion;
    String occupancyBand;
    String bookingWindowBand;
    BigDecimal dynamicAdjustmentPercent;
    BigDecimal rawDynamicRate;
    BigDecimal dynamicRecommendedRate;
    Long manualOverrideId;
    String manualOverrideType;
    BigDecimal manualValue;
    String manualOverrideReason;
    Long manualOverrideOperatorId;
    BigDecimal finalRate;
    String rateSource;
}
