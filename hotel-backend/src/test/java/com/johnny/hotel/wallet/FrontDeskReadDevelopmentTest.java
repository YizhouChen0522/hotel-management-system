package com.johnny.hotel.wallet;

import com.johnny.hotel.frontdesk.FrontDeskReadService;
import com.johnny.hotel.stay.StayAdjustmentRequest;
import com.johnny.hotel.stay.StayAdjustmentService;
import com.johnny.hotel.stay.StayAdjustmentType;
import com.johnny.hotel.workorder.RoomWorkOrderService;
import com.johnny.hotel.workorder.WorkOrderRequests;
import com.johnny.hotel.workorder.WorkOrderSeverity;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FrontDeskReadDevelopmentTest extends FinancialDevelopmentFixture {
    @Autowired FrontDeskReadService frontDesk;
    @Autowired StayAdjustmentService adjustments;
    @Autowired RoomWorkOrderService workOrders;

    @Test
    void businessDateClassifiesPendingArrivalsInHouseAndEffectiveDepartures() {
        long pending = createBooking("CUSTOMER");
        clock.onDateChange(null);
        clock.at(arrival.plusDays(1).atTime(9, 0));
        as("STAFF");
        var before = frontDesk.dashboard(uid("STAFF"));
        assertEquals(arrival, before.time().businessDate());
        assertEquals(arrival.plusDays(1), before.time().hotelDate());
        assertTrue(before.pendingReservations().stream().anyMatch(row -> row.getBookingId() == pending));
        assertTrue(before.arrivals().stream().anyMatch(row -> row.getBookingId() == pending));
        assertTrue(before.summary().todayArrivals() >= 1);

        clock.at(arrival.atTime(12, 0));
        long arrived = stay("OTHER_CUSTOMER");
        as("MANAGER");
        adjustments.apply(sid(arrived), StayAdjustmentRequest.builder()
                .type(StayAdjustmentType.EARLY_CHECKOUT)
                .requestKey(run + "early")
                .reason("Direct front desk read test")
                .build());

        var after = frontDesk.dashboard(uid("MANAGER"));
        assertTrue(after.inHouse().stream().anyMatch(row -> row.getStayId() == sid(arrived)));
        assertTrue(after.departures().stream().anyMatch(row -> row.getStayId() == sid(arrived)
                && arrival.equals(row.getPlannedCheckout())));
        assertTrue(after.arrivals().stream().noneMatch(row -> row.getBookingId() == arrived));
        assertTrue(after.summary().todayDepartures() >= 1);
        assertTrue(after.summary().inHouseGuests() >= 1);
        assertTrue(after.financialAttention().stream().anyMatch(row -> row.getStayId() == sid(arrived)));
        assertEquals(arrival, after.time().businessDate());
    }

    @Test
    void roomBoardUsesRoomStatusCurrentStayAndBlockingWorkOrder() {
        long booking = stay();
        as("STAFF");
        var occupied = frontDesk.roomBoard(uid("STAFF")).rooms().stream()
                .filter(room -> room.getRoomId() == room1).findFirst().orElseThrow();
        assertEquals(4, occupied.getRoomStatus());
        assertEquals(sid(booking), occupied.getStayId());
        assertNotNull(occupied.getPrimaryGuest());

        as("MANAGER");
        workOrders.report(WorkOrderRequests.Report.builder()
                .roomId(room3)
                .requestKey(run + "maintenance")
                .damageType("Fixture repair")
                .description("Blocked until repair is complete")
                .severity(WorkOrderSeverity.MEDIUM)
                .blocksRoomRelease(true)
                .build());
        var maintenance = frontDesk.roomBoard(uid("MANAGER")).rooms().stream()
                .filter(room -> room.getRoomId() == room3).findFirst().orElseThrow();
        assertEquals(3, maintenance.getRoomStatus());
        assertEquals(1, maintenance.getBlockingWorkOrderCount());
        assertTrue(maintenance.getBlockingWorkOrder().contains("Blocked until repair"));
        assertTrue(frontDesk.dashboard(uid("MANAGER")).summary().blockedRooms() >= 1);
    }

    @Test
    void operationalReadsRejectHrAndCustomer() throws Exception {
        for (String role : new String[]{"HR_ADMIN", "CUSTOMER"}) {
            mvc.perform(get("/api/staff/dashboard/front-desk").with(authentication(auth(role))))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/staff/rooms/board").with(authentication(auth(role))))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/staff/dashboard/front-desk").with(authentication(auth("STAFF"))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/staff/rooms/board").with(authentication(auth("STAFF"))))
                .andExpect(status().isOk());
    }
}
