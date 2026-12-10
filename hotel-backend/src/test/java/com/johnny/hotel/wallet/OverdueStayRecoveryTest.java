package com.johnny.hotel.wallet;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.nightaudit.NightAuditService;
import com.johnny.hotel.stay.StayAdjustmentRequest;
import com.johnny.hotel.stay.StayAdjustmentService;
import com.johnny.hotel.stay.StayAdjustmentType;
import com.johnny.hotel.stay.StayQueryService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class OverdueStayRecoveryTest extends FinancialDevelopmentFixture {
    @Autowired StayAdjustmentService adjustmentService;
    @Autowired StayQueryService stayQueries;
    @Autowired NightAuditService nightAudit;

    @Test
    void overdueStayRecoversOneAuditedNightAtATime() {
        long booking = stay();
        long stayId = sid(booking);
        LocalDate originalDeparture = arrival.plusDays(3);

        clock.at(originalDeparture.atTime(10, 0));
        assertEquals(originalDeparture, businessDates.current().getBusinessDate());
        clock.onDateChange(null);
        clock.at(originalDeparture.plusDays(2).atTime(10, 0));

        as("MANAGER");
        assertFalse(nightAudit.precheck(uid("MANAGER")).blockers().isEmpty());
        assertEquals(originalDeparture.plusDays(1),
                stayQueries.actionEligibility(stayId).recoveryExtensionEnd());
        assertThrows(BusinessException.class,
                () -> adjustmentService.apply(stayId,
                        extend(stayId, originalDeparture.plusDays(2), "overdue_jump_1")));
        assertEquals(0, adjustmentCount(stayId));

        adjustmentService.apply(stayId,
                extend(stayId, originalDeparture.plusDays(1), "overdue_step_1"));
        assertEquals(1, adjustmentCount(stayId));
        assertEquals(1, nightlyChargeCount(stayId, originalDeparture));
        assertEquals("COMPLETED", nightAudit.execute("overdue-audit-1-" + run,
                uid("MANAGER")).run().getStatus());
        assertEquals(originalDeparture.plusDays(1), businessDates.current().getBusinessDate());

        adjustmentService.apply(stayId,
                extend(stayId, originalDeparture.plusDays(2), "overdue_step_2"));
        assertEquals(1, nightlyChargeCount(stayId, originalDeparture.plusDays(1)));
        assertEquals("COMPLETED", nightAudit.execute("overdue-audit-2-" + run,
                uid("MANAGER")).run().getStatus());
        assertEquals(originalDeparture.plusDays(2), businessDates.current().getBusinessDate());

        var outstanding = due(booking);
        assertTrue(outstanding.signum() > 0);
        payCash(booking, outstanding.toPlainString());
        checkout(booking);
        assertEquals(2, stayState(booking));
        assertEquals(0, due(booking).signum());
        assertThrows(BusinessException.class,
                () -> nightAudit.execute("illegal-future-audit-" + run,
                        uid("MANAGER")));
    }

    @Test
    void afterLateCutoffRequiresAnAdditionalChargedNightBeforeCheckout() {
        long booking = stay();
        long stayId = sid(booking);
        LocalDate departure = arrival.plusDays(3);

        clock.at(departure.atTime(10, 0));
        clock.onDateChange(null);
        clock.at(departure.plusDays(2).atTime(10, 0));
        as("MANAGER");
        adjustmentService.apply(stayId,
                extend(stayId, departure.plusDays(1), "late_recovery_1"));
        nightAudit.execute("late-recovery-audit-1-" + run, uid("MANAGER"));
        adjustmentService.apply(stayId,
                extend(stayId, departure.plusDays(2), "late_recovery_2"));
        nightAudit.execute("late-recovery-audit-2-" + run, uid("MANAGER"));

        clock.at(departure.plusDays(2).atTime(22, 0));
        payCash(booking, due(booking).toPlainString());
        assertThrows(BusinessException.class, () -> checkout(booking));
        assertEquals(1, stayState(booking));

        adjustmentService.apply(stayId,
                extend(stayId, departure.plusDays(3), "charged_late_night"));
        assertEquals(1, nightlyChargeCount(stayId, departure.plusDays(2)));
        payCash(booking, due(booking).toPlainString());
        checkout(booking);
        assertEquals(2, stayState(booking));
        assertEquals(0, due(booking).signum());
    }

    private StayAdjustmentRequest extend(long stayId, LocalDate newEnd, String key) {
        return StayAdjustmentRequest.builder()
                .type(StayAdjustmentType.EXTENSION)
                .newEnd(newEnd)
                .requestKey(key)
                .reason("Audited overdue Stay recovery " + stayId)
                .build();
    }

    private int adjustmentCount(long stayId) {
        return jdbc.queryForObject(
                "SELECT COUNT(*) FROM stay_adjustment WHERE stay_id=?",
                Integer.class, stayId);
    }

    private BigDecimal due(long booking) {
        return queries.byBooking(booking, uid("CUSTOMER")).balanceAmount();
    }

    private int nightlyChargeCount(long stayId, LocalDate serviceDate) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM folio_item i
                JOIN folio f ON f.id=i.folio_id
                WHERE f.stay_id=? AND i.item_type='ROOM_CHARGE'
                  AND i.business_date=? AND i.posting_business_date=?
                """, Integer.class, stayId, serviceDate, serviceDate);
    }
}
