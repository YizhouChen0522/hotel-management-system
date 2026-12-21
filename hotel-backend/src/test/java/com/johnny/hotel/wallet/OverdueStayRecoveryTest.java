package com.johnny.hotel.wallet;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.nightaudit.NightAuditService;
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

class OverdueStayRecoveryTest extends FinancialDevelopmentFixture {
    @Autowired StayAdjustmentService adjustments;
    @Autowired NightAuditService nightAudit;

    @Test
    void futureNightsCannotBeLockedThroughAnEarlyStayExtension() {
        long booking = stay();
        long stayId = sid(booking);
        BigDecimal contract = contractPrice(booking);
        as("MANAGER");

        assertThrows(BusinessException.class, () -> adjustments.apply(stayId,
                extend(arrival.plusDays(4), "future_lock_" + run)));
        assertEquals(0, adjustmentCount(stayId));
        assertEquals(0, extensionChargeCount(stayId));
        assertEquals(0, contract.compareTo(contractPrice(booking)));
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
