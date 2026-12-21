package com.johnny.hotel.service.impl;

import com.johnny.hotel.dto.pricing.NightlyRate;
import com.johnny.hotel.dto.pricing.RoomPriceQuote;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.mapper.RoomRateMapper;
import com.johnny.hotel.mapper.RoomTypeMapper;
import com.johnny.hotel.pricing.BookingWindowBand;
import com.johnny.hotel.pricing.DynamicPricingCell;
import com.johnny.hotel.pricing.OccupancyBand;
import com.johnny.hotel.pricing.PricingDecision;
import com.johnny.hotel.pricing.PricingMapper;
import com.johnny.hotel.service.PricingService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import static com.johnny.hotel.service.support.BillingRules.dates;
import static com.johnny.hotel.service.support.BillingRules.money;
import static com.johnny.hotel.service.support.BillingRules.require;

@Service
@RequiredArgsConstructor
public class PricingServiceImpl implements PricingService {
    private final RoomTypeMapper types;
    private final RoomRateMapper rates;
    private final PricingMapper pricing;
    private final Clock clock;

    @Override
    public RoomPriceQuote quoteRoomType(Long type, LocalDate start, LocalDate end) {
        var nights = explain(type, start, end).stream()
                .map(decision -> new NightlyRate(decision.getStayDate(), type,
                        decision.getFinalRate(), decision.getRateSource(),
                        decision.getDynamicPolicyId(), decision.getManualOverrideId()))
                .toList();
        var total = money(nights.stream().map(NightlyRate::getPrice)
                .reduce(BigDecimal.ZERO, BigDecimal::add), 10);
        return new RoomPriceQuote(type, start, end,
                Math.toIntExact(ChronoUnit.DAYS.between(start, end)), nights, total);
    }

    @Override
    public List<PricingDecision> explain(Long type, LocalDate start, LocalDate end) {
        dates(start, end);
        var roomType = types.selectById(type);
        require(roomType != null
                && roomType.getStatus() == com.johnny.hotel.enums.RoomTypeStatus.ENABLED.getCode(),
                "Room type does not exist or is disabled");

        var calendar = rates.selectByRoomTypeIdAndDateRange(type, start, end).stream()
                .collect(Collectors.toMap(com.johnny.hotel.entity.RoomRate::getRateDate, rate -> rate));
        var policy = pricing.active();
        List<OccupancyBand> occupancyBands = policy == null
                ? List.of() : pricing.occupancy(policy.getId());
        List<BookingWindowBand> windowBands = policy == null
                ? List.of() : pricing.windows(policy.getId());
        List<DynamicPricingCell> cells = policy == null
                ? List.of() : pricing.cells(policy.getId());

        var decisions = new ArrayList<PricingDecision>();
        for (LocalDate date = start; date.isBefore(end); date = date.plusDays(1)) {
            var scheduled = calendar.get(date);
            BigDecimal base = money(scheduled == null
                    ? roomType.getBasePrice() : scheduled.getPrice(), 10);
            int sellable = pricing.sellable();
            int committed = pricing.committed(date);
            BigDecimal occupancy = sellable == 0
                    ? new BigDecimal("100.00")
                    : BigDecimal.valueOf(committed).multiply(BigDecimal.valueOf(100))
                            .divide(BigDecimal.valueOf(sellable), 2, RoundingMode.HALF_UP);
            int leadDays = Math.max(0, (int) ChronoUnit.DAYS.between(LocalDate.now(clock), date));

            OccupancyBand occupancyBand = null;
            BookingWindowBand windowBand = null;
            BigDecimal adjustment = BigDecimal.ZERO;
            BigDecimal raw = base;
            BigDecimal recommended = base;
            String source = scheduled == null ? "BASE" : scheduled.getRateSource();

            if (policy != null) {
                int percent = occupancy.setScale(0, RoundingMode.FLOOR).intValue();
                occupancyBand = occupancyBands.stream()
                        .filter(band -> percent >= band.getLowerInclusive()
                                && percent < band.getUpperExclusive())
                        .findFirst().orElseThrow(() -> new BusinessException(
                                "Active policy has no occupancy band"));
                windowBand = windowBands.stream()
                        .filter(band -> leadDays >= band.getMinDays()
                                && (band.getMaxDays() == null || leadDays <= band.getMaxDays()))
                        .findFirst().orElseThrow(() -> new BusinessException(
                                "Active policy has no booking window band"));
                Long occupancyId = occupancyBand.getId();
                Long windowId = windowBand.getId();
                var cell = cells.stream()
                        .filter(candidate -> candidate.getOccupancyBandId().equals(occupancyId)
                                && candidate.getBookingWindowBandId().equals(windowId))
                        .findFirst().orElseThrow(() -> new BusinessException(
                                "Active pricing matrix is incomplete"));
                adjustment = cell.getAdjustmentPercent();
                raw = calculatedNightlyRate(base.multiply(BigDecimal.ONE.add(
                        adjustment.divide(BigDecimal.valueOf(100), 8, RoundingMode.HALF_UP))));
                recommended = clamp(raw, base.multiply(policy.getMinimumMultiplier()),
                        base.multiply(policy.getMaximumMultiplier()));
                source = "DYNAMIC";
            }

            var override = pricing.override(type, date);
            BigDecimal finalRate = recommended;
            if (override != null) {
                if ("FIXED_RATE".equals(override.getOverrideType())) {
                    finalRate = money(override.getOverrideValue(), 10);
                    source = "MANUAL_FIXED";
                } else {
                    var adjusted = recommended.multiply(BigDecimal.ONE.add(
                            override.getOverrideValue().divide(
                                    BigDecimal.valueOf(100), 8, RoundingMode.HALF_UP)));
                    finalRate = policy == null
                            ? calculatedNightlyRate(adjusted)
                            : clamp(adjusted, base.multiply(policy.getMinimumMultiplier()),
                                    base.multiply(policy.getMaximumMultiplier()));
                    source = "MANUAL_PERCENT";
                }
            }
            require(finalRate.signum() > 0, "Nightly rate must be positive");
            decisions.add(PricingDecision.builder()
                    .stayDate(date)
                    .roomTypeId(type)
                    .baseRate(base)
                    .propertyOccupancy(occupancy)
                    .sellableRoomCount(sellable)
                    .committedRoomCount(committed)
                    .leadDays(leadDays)
                    .dynamicPolicyId(policy == null ? null : policy.getId())
                    .dynamicPolicyVersion(policy == null ? null : policy.getVersionNo())
                    .occupancyBand(occupancyBand == null ? null : occupancyBand.getLabel())
                    .bookingWindowBand(windowBand == null ? null : windowBand.getLabel())
                    .dynamicAdjustmentPercent(adjustment)
                    .rawDynamicRate(raw)
                    .dynamicRecommendedRate(recommended)
                    .manualOverrideId(override == null ? null : override.getId())
                    .manualOverrideType(override == null ? null : override.getOverrideType())
                    .manualValue(override == null ? null : override.getOverrideValue())
                    .manualOverrideReason(override == null ? null : override.getReason())
                    .manualOverrideOperatorId(override == null ? null : override.getUpdatedBy())
                    .finalRate(finalRate)
                    .rateSource(source)
                    .build());
        }
        return decisions;
    }

    private BigDecimal calculatedNightlyRate(BigDecimal calculated) {
        return money(calculated.setScale(2, RoundingMode.HALF_UP), 10);
    }

    private BigDecimal clamp(BigDecimal value, BigDecimal minimum, BigDecimal maximum) {
        return calculatedNightlyRate(value.max(minimum).min(maximum));
    }
}
