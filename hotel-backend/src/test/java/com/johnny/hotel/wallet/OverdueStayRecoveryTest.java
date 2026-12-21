package com.johnny.hotel.wallet;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.nightaudit.NightAuditService;
import com.johnny.hotel.pricing.ManualRateService;
import com.johnny.hotel.pricing.PricingRequests;
import com.johnny.hotel.stay.StayAdjustmentRequest;
import com.johnny.hotel.stay.StayAdjustmentService;
import com.johnny.hotel.stay.StayAdjustmentType;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OverdueStayRecoveryTest extends FinancialDevelopmentFixture {
    @Autowired StayAdjustmentService adjustments;
    @Autowired NightAuditService nightAudit;
    @Autowired ManualRateService manualRates;

    @Test
    void earlyExtensionLocksOneNightButRecognizesRevenueAfterService() {
        assertEquals(1, jdbc.queryForObject(
                "SELECT success FROM flyway_schema_history WHERE version='68'",
                Integer.class));
        long booking = stay();
        long stayId = sid(booking);
        LocalDate serviceDate = arrival.plusDays(3);
        BigDecimal contract = contractPrice(booking);
        clock.at(arrival.plusDays(2).atTime(10, 0));
        clock.onDateChange(null);
        as("MANAGER");

        manualRates.save(override(serviceDate, "220.00", "Guest accepted quoted rate"),
                uid("MANAGER"));
        var first = adjustments.apply(stayId,
                extend(serviceDate.plusDays(1), "early_first_" + run));
        var rate = adjustments.nightlyRates(stayId).get(0);

        assertEquals(serviceDate, rate.getStayDate());
        assertEquals(new BigDecimal("220.00"), rate.getRateAmount());
        assertEquals("MANUAL_FIXED", rate.getRateSource());
        assertEquals("Guest accepted quoted rate", rate.getManualOverrideReason());
        assertEquals(uid("MANAGER"), rate.getManualOverrideOperatorId());
        assertEquals(1, extensionChargeCount(stayId));
        assertEquals(0, recognizedNightsFrom(stayId, serviceDate));
        assertThrows(BusinessException.class, () -> adjustments.apply(stayId,
                extend(serviceDate.plusDays(2), "early_second_" + run)));

        manualRates.save(override(serviceDate, "999.00", "Market rate changed"),
                uid("MANAGER"));
        assertEquals(first.getId(), adjustments.apply(stayId,
                extend(serviceDate.plusDays(1), "early_first_" + run)).getId());
        assertEquals(new BigDecimal("220.00"), lockedRate(stayId, serviceDate));
        assertEquals("Guest accepted quoted rate",
                adjustments.nightlyRates(stayId).get(0).getManualOverrideReason());
        assertEquals(0, contract.compareTo(contractPrice(booking)));

        clock.at(serviceDate.atTime(10, 0));
        nightAudit.execute("early-prior-night-" + run, uid("MANAGER"));
        assertEquals(0, recognizedNightsFrom(stayId, serviceDate));

        LocalDate secondNight = serviceDate.plusDays(1);
        manualRates.save(override(secondNight, "330.00", "New one-night agreement"),
                uid("MANAGER"));
        adjustments.apply(stayId,
                extend(secondNight.plusDays(1), "early_next_day_" + run));
        assertEquals(new BigDecimal("330.00"), lockedRate(stayId, secondNight));
        assertEquals(2, extensionChargeCount(stayId));

        clock.at(serviceDate.plusDays(1).atTime(10, 0));
        nightAudit.execute("early-service-night-" + run, uid("MANAGER"));
        assertEquals(1, recognizedNightsFrom(stayId, serviceDate));
        assertEquals(new BigDecimal("220.00"), recognizedAmount(stayId, serviceDate));
        assertEquals(1, jdbc.queryForObject("""
                SELECT COUNT(*) FROM revenue_recognition revenue
                JOIN folio_item item ON item.id=revenue.source_id
                WHERE revenue.source_type='FOLIO_ITEM'
                  AND item.stay_adjustment_id=? AND revenue.amount=item.amount
                """, Integer.class, first.getId()));
        nightAudit.execute("early-service-night-" + run, uid("MANAGER"));
        assertEquals(1, recognizedNightsFrom(stayId, serviceDate));

        clock.at(secondNight.plusDays(1).atTime(10, 0));
        nightAudit.execute("second-service-night-" + run, uid("MANAGER"));
        assertEquals(2, recognizedNightsFrom(stayId, serviceDate));
        assertEquals(new BigDecimal("330.00"), recognizedAmount(stayId, secondNight));
    }

    @Test
    void earlyCheckoutReversesAnAlreadyConfirmedFutureNight() {
        long booking = stay();
        long stayId = sid(booking);
        LocalDate extensionNight = arrival.plusDays(3);
        clock.at(arrival.plusDays(1).atTime(10, 0));
        as("MANAGER");
        adjustments.apply(stayId, extend(extensionNight.plusDays(1), "reversed_future_" + run));

        clock.at(extensionNight.atTime(10, 0));
        assertTrue(queries.byBooking(booking, uid("CUSTOMER")).balanceAmount().signum() > 0);

        adjustments.apply(stayId, StayAdjustmentRequest.builder()
                .type(StayAdjustmentType.EARLY_CHECKOUT)
                .requestKey("early_after_extension_" + run)
                .reason("Guest requested early departure")
                .build());

        assertEquals(1, jdbc.queryForObject("""
                SELECT COUNT(*) FROM folio_item reversal
                JOIN folio_item charge ON charge.id=reversal.source_item_id
                JOIN folio folio ON folio.id=charge.folio_id
                WHERE folio.stay_id=? AND charge.business_date=?
                  AND charge.stay_adjustment_id IS NOT NULL
                  AND reversal.item_type='EARLY_CHECKOUT_REVERSAL'
                """, Integer.class, stayId, extensionNight));
        assertEquals(0, recognizedNightsFrom(stayId, extensionNight));
        assertEquals(0, queries.byBooking(booking, uid("CUSTOMER"))
                .balanceAmount().signum());
        checkout(booking);
        assertEquals(2, stayState(booking));
    }

    @Test
    void pricingAuditReadKeepsCustomerAndHrOutsideStaffSurface() throws Exception {
        long stayId = sid(stay());
        String path = "/api/admin/stays/" + stayId + "/stay-adjustments/nightly-rates";
        mvc.perform(get(path).with(authentication(auth("STAFF"))))
                .andExpect(status().isOk());
        mvc.perform(get(path).with(authentication(auth("CUSTOMER"))))
                .andExpect(status().isForbidden());
        mvc.perform(get(path).with(authentication(auth("HR_ADMIN"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void overdueStayDoesNotCreateUnconfirmedNightsOrBlockAudit() {
        long booking = stay();
        long stayId = sid(booking);
        LocalDate departure = arrival.plusDays(3);
        BigDecimal contract = contractPrice(booking);

        clock.at(departure.atTime(10, 0));
        clock.onDateChange(null);
        clock.at(departure.plusDays(2).atTime(10, 0));
        as("MANAGER");

        assertEquals("COMPLETED", nightAudit.execute(
                "unconfirmed-first-" + run, uid("MANAGER")).run().getStatus());
        assertEquals("COMPLETED", nightAudit.execute(
                "unconfirmed-second-" + run, uid("MANAGER")).run().getStatus());
        assertEquals(departure.plusDays(2), businessDates.current().getBusinessDate());
        assertEquals(0, adjustmentCount(stayId));
        assertEquals(0, extensionChargeCount(stayId));
        assertEquals(0, recognizedNightsFrom(stayId, departure));
        assertEquals(1, stayState(booking));
        assertEquals(4, jdbc.queryForObject("SELECT status FROM room WHERE id=?",
                Integer.class, room1));
        assertEquals(0, contract.compareTo(contractPrice(booking)));

        nightAudit.execute("unconfirmed-first-" + run, uid("MANAGER"));
        assertEquals(0, extensionChargeCount(stayId));
        assertThrows(BusinessException.class, () -> nightAudit.execute(
                "unconfirmed-future-" + run, uid("MANAGER")));
    }

    @Test
    void explicitOverdueExtensionsLockEachConfirmedNightAtItsOwnPrice() {
        long booking = stay();
        long stayId = sid(booking);
        LocalDate departure = arrival.plusDays(3);
        BigDecimal contract = contractPrice(booking);

        clock.at(departure.atTime(10, 0));
        clock.onDateChange(null);
        clock.at(departure.plusDays(2).atTime(10, 0));
        as("MANAGER");
        nightAudit.execute("price-audit-first-" + run, uid("MANAGER"));
        nightAudit.execute("price-audit-second-" + run, uid("MANAGER"));

        assertThrows(BusinessException.class, () -> adjustments.apply(stayId,
                extend(departure.plusDays(2), "illegal_jump_" + run)));
        assertEquals(0, adjustmentCount(stayId));

        jdbc.update("UPDATE room_type SET base_price=120 WHERE id=?", type1);
        var first = adjustments.apply(stayId, extend(departure.plusDays(1), "first_night_" + run));
        jdbc.update("UPDATE room_type SET base_price=150 WHERE id=?", type1);
        var second = adjustments.apply(stayId, extend(departure.plusDays(2), "second_night_" + run));

        assertEquals(first.getId(), adjustments.apply(stayId,
                extend(departure.plusDays(1), "first_night_" + run)).getId());
        assertEquals(2, adjustmentCount(stayId));
        assertEquals(2, extensionChargeCount(stayId));
        assertEquals(new BigDecimal("120.00"), lockedRate(stayId, departure));
        assertEquals(new BigDecimal("150.00"), lockedRate(stayId, departure.plusDays(1)));
        assertEquals(0, contract.compareTo(contractPrice(booking)));
        assertTrue(second.getId() > first.getId());

        clock.at(departure.plusDays(3).atTime(10, 0));
        nightAudit.execute("recognized-confirmed-" + run, uid("MANAGER"));
        assertEquals(2, recognizedNightsFrom(stayId, departure));
        nightAudit.execute("recognized-confirmed-" + run, uid("MANAGER"));
        assertEquals(2, recognizedNightsFrom(stayId, departure));
    }

    private StayAdjustmentRequest extend(LocalDate newEnd, String key) {
        return StayAdjustmentRequest.builder()
                .type(StayAdjustmentType.EXTENSION)
                .newEnd(newEnd)
                .requestKey(key)
                .reason("Guest requested and staff confirmed one additional night")
                .build();
    }

    private int adjustmentCount(long stayId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM stay_adjustment WHERE stay_id=?",
                Integer.class, stayId);
    }

    private int extensionChargeCount(long stayId) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM folio_item i
                JOIN folio f ON f.id=i.folio_id
                WHERE f.stay_id=? AND i.item_type='ROOM_CHARGE'
                  AND i.stay_adjustment_id IS NOT NULL
                """, Integer.class, stayId);
    }

    private BigDecimal lockedRate(long stayId, LocalDate serviceDate) {
        return jdbc.queryForObject("""
                SELECT rate_amount FROM stay_extension_nightly_rate
                WHERE stay_id=? AND stay_date=?
                """, BigDecimal.class, stayId, serviceDate);
    }

    private PricingRequests.Override override(LocalDate date, String amount, String reason) {
        return PricingRequests.Override.builder()
                .roomTypeId(type1)
                .startDate(date)
                .endDate(date)
                .overrideType("FIXED_RATE")
                .value(new BigDecimal(amount))
                .reason(reason)
                .build();
    }

    private BigDecimal recognizedAmount(long stayId, LocalDate date) {
        return jdbc.queryForObject("""
                SELECT amount FROM revenue_recognition
                WHERE stay_id=? AND category='ROOM_REVENUE' AND revenue_date=?
                """, BigDecimal.class, stayId, date);
    }

    private int recognizedNightsFrom(long stayId, LocalDate date) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM revenue_recognition
                WHERE stay_id=? AND category='ROOM_REVENUE' AND revenue_date>=?
                """, Integer.class, stayId, date);
    }

    private BigDecimal contractPrice(long booking) {
        return jdbc.queryForObject("SELECT total_price FROM booking WHERE id=?",
                BigDecimal.class, booking);
    }
}
