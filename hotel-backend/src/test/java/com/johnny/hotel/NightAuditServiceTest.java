package com.johnny.hotel;

import com.johnny.hotel.businessdate.BusinessDateControl;
import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.finance.RevenueRecognitionService;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.nightaudit.NightAuditBlocker;
import com.johnny.hotel.nightaudit.NightAuditMapper;
import com.johnny.hotel.nightaudit.NightAuditRun;
import com.johnny.hotel.nightaudit.NightAuditService;
import com.johnny.hotel.nightaudit.NightAuditStateService;
import com.johnny.hotel.pagination.PaginationProperties;
import com.johnny.hotel.pagination.PaginationSupport;
import com.johnny.hotel.payment.ReservationPaymentFulfillmentService;
import com.johnny.hotel.reservation.ReservationLifecycleService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class NightAuditServiceTest {
    private final NightAuditMapper db = mock(NightAuditMapper.class);
    private final NightAuditStateService state = mock(NightAuditStateService.class);
    private final BusinessDateService dates = mock(BusinessDateService.class);
    private final ReservationPaymentFulfillmentService fulfillment = mock(ReservationPaymentFulfillmentService.class);
    private final ReservationLifecycleService reservations = mock(ReservationLifecycleService.class);
    private final GuestAccess access = mock(GuestAccess.class);
    private final RevenueRecognitionService revenue = mock(RevenueRecognitionService.class);
    private final LocalDate date = LocalDate.of(2026, 9, 22);
    private final NightAuditRun run = NightAuditRun.builder()
            .id(8L).businessDate(date).status("STARTING").build();
    private NightAuditService service;

    @BeforeEach
    void setup() {
        var properties = new PaginationProperties();
        properties.setMaxPageSize(100);
        properties.setBrowseLimit(100);
        service = new NightAuditService(db, state, dates, fulfillment, reservations,
                access, revenue, new PaginationSupport(properties));
        when(access.activeRoles(1L)).thenReturn(Set.of("MANAGER"));
        when(dates.current()).thenReturn(BusinessDateControl.builder()
                .businessDate(date).state("OPEN").build());
        when(state.begin("key", 1L)).thenReturn(run);
        when(state.claim(8L)).thenReturn("token");
        when(db.blockers(8L)).thenReturn(List.of());
        when(state.finish(8L, "token", 1L)).thenReturn(NightAuditRun.builder()
                .id(8L).businessDate(date).status("COMPLETED").build());
    }

    @Test
    void historyIsFilteredPagedAndCapped() {
        when(db.history(date.minusDays(2), date, "COMPLETED", 20, 20)).thenReturn(List.of(run));
        when(db.historyCount(date.minusDays(2), date, "COMPLETED")).thenReturn(41L);
        var result = service.history(1L, date.minusDays(2), date, "completed", 2, 20);
        assertEquals(2, result.getPage());
        assertEquals(41, result.getTotal());
        assertTrue(result.isHasNext());
        assertThrows(RuntimeException.class,
                () -> service.history(1L, null, null, null, 1, 101));
    }

    @Test
    void happyPathAdvancesOnlyAfterAllSteps() {
        assertEquals("COMPLETED", service.execute("key", 1L).run().getStatus());
        var order = inOrder(state, revenue);
        order.verify(state).step(8L, "token", "PAYMENT_RECOVERY");
        order.verify(state).step(8L, "token", "ARRIVALS");
        order.verify(state).step(8L, "token", "REVENUE_RECOGNITION");
        order.verify(revenue).recognize(date);
        order.verify(state).step(8L, "token", "DAILY_SUMMARY");
        order.verify(revenue).summarize(date, 8L);
        order.verify(state).step(8L, "token", "FINAL_VALIDATION");
        order.verify(state).finish(8L, "token", 1L);
    }

    @Test
    void pendingArrivalBlocksBeforeClosingWork() {
        when(state.begin("key", 1L)).thenReturn(NightAuditRun.builder()
                .id(8L).businessDate(date).status("BLOCKED").build());
        assertEquals("BLOCKED", service.execute("key", 1L).run().getStatus());
        verify(state, never()).claim(anyLong());
        verifyNoInteractions(fulfillment, reservations, revenue);
    }

    @Test
    void approvedArrivalUsesExistingNoShowDomainActionExactlyOnce() {
        when(db.approvedArrivals(date)).thenReturn(List.of(12L));
        service.execute("key", 1L);
        verify(reservations).noShowForNightAudit(12L, 1L,
                "Night Audit no-show for " + date, date);
    }

    @Test
    void blockedPrecheckNeverRunsClosingSteps() {
        when(state.begin("key", 1L)).thenReturn(NightAuditRun.builder()
                .id(8L).businessDate(date).status("BLOCKED").build());
        service.execute("key", 1L);
        verify(state, never()).prepare(anyLong(), anyString());
        verify(state, never()).finish(anyLong(), anyString(), anyLong());
    }

    @Test
    void successfulIncompletePaymentIsFulfilledBeforeAdvance() {
        when(db.incompletePayments(date)).thenReturn(List.of(31L), List.of());
        service.execute("key", 1L);
        verify(fulfillment).fulfill(31L);
        verify(state).finish(8L, "token", 1L);
    }

    @Test
    void failedRecoveryBlocksAdvance() {
        when(db.incompletePayments(date)).thenReturn(List.of(31L));
        doThrow(new RuntimeException("provider recovery failed")).when(fulfillment).fulfill(31L);
        when(db.blockers(8L)).thenReturn(List.of(NightAuditBlocker.builder().build()));
        when(state.block(8L, "token")).thenReturn(NightAuditRun.builder()
                .id(8L).businessDate(date).status("BLOCKED").build());
        service.execute("key", 1L);
        verify(state, atLeastOnce()).addBlocker(eq(8L), eq("PAYMENT_FULFILLMENT"),
                eq("PAYMENT_ATTEMPT"), eq(31L), anyString());
        verify(state, never()).finish(anyLong(), anyString(), anyLong());
    }

    @Test
    void completedDuplicateRequestIsIdempotent() {
        when(db.byRequest("key")).thenReturn(NightAuditRun.builder()
                .id(8L).businessDate(date).status("COMPLETED").build());
        assertEquals("COMPLETED", service.execute("key", 1L).run().getStatus());
        verify(state, never()).claim(anyLong());
        verifyNoInteractions(revenue);
    }

    @Test
    void overdueStayIsAttentionOnlyAndNeverCreatesCharges() {
        when(db.overdueStays(date)).thenReturn(List.of(1203L));
        var precheck = service.precheck(1L);
        assertEquals(List.of(1203L), precheck.overdueStayIds());
        assertTrue(precheck.blockers().isEmpty());

        assertEquals("COMPLETED", service.execute("key", 1L).run().getStatus());
        verify(state).begin("key", 1L);
        verify(state, never()).addBlocker(eq(8L), eq("OVERDUE_DEPARTURE"),
                eq("STAY"), eq(1203L), anyString());
        verify(revenue).recognize(date);
    }
}
