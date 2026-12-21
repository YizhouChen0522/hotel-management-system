package com.johnny.hotel.wallet;

import com.johnny.hotel.frontdesk.FrontDeskReadService;
import com.johnny.hotel.frontdesk.RoomTimelineService;
import com.johnny.hotel.frontdesk.StaffSearchService;
import com.johnny.hotel.dto.ApproveBookingRequest;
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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FrontDeskReadDevelopmentTest extends FinancialDevelopmentFixture {
    @Autowired FrontDeskReadService frontDesk;
    @Autowired RoomTimelineService timeline;
    @Autowired StaffSearchService search;
    @Autowired StayAdjustmentService adjustments;
    @Autowired RoomWorkOrderService workOrders;

    @Test
    void overdueOccupancyIsVisibleWithoutInventingAnExtension() {
        long booking = stay();
        long stayId = sid(booking);
        clock.onDateChange(null);
        clock.at(arrival.plusDays(4).atTime(10, 0));

        as("STAFF");
        var dashboard = frontDesk.dashboard(uid("STAFF"));

        assertTrue(dashboard.summary().overdueStays() >= 1);
        assertTrue(dashboard.overdueStays().stream()
                .anyMatch(row -> row.getStayId() == stayId));
        assertTrue(dashboard.overdueStays().stream()
                .anyMatch(row -> row.getCheckoutAttention()
                        .contains("Unconfirmed overdue occupancy")));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM stay_adjustment WHERE stay_id=?", Integer.class, stayId));
    }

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
        mvc.perform(get("/api/staff/rooms/timeline").with(authentication(auth("STAFF"))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/staff/rooms/timeline").with(authentication(auth("HR_ADMIN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/rooms/timeline").with(authentication(auth("CUSTOMER"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/search?type=BOOKING&value=1")
                        .with(authentication(auth("HR_ADMIN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/search?type=STAY&value=1")
                        .with(authentication(auth("CUSTOMER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void timelineSeparatesApprovedBookingStayAndMaintenance() {
        long pending = createBooking("CUSTOMER");
        as("MANAGER");
        var approval = new ApproveBookingRequest();
        approval.setAssignedRoomId(room1);
        bookings.approveBooking(pending, approval, uid("MANAGER"));
        long arrived = stay("OTHER_CUSTOMER");
        workOrders.report(WorkOrderRequests.Report.builder()
                .roomId(room4)
                .requestKey(run + "timeline-maintenance")
                .damageType("Timeline fixture repair")
                .description("Timeline fixture blocker")
                .severity(WorkOrderSeverity.MEDIUM)
                .blocksRoomRelease(true)
                .build());

        var result = timeline.read(uid("MANAGER"), null, null, run + "_", null, 1);
        assertEquals(arrival, result.startDate());
        assertEquals(14, result.days());
        var reserved = result.rooms().stream().filter(room -> room.roomId() == room1).findFirst().orElseThrow();
        assertTrue(reserved.dates().get(0).events().stream().anyMatch(event ->
                "BOOKING".equals(event.type()) && event.bookingId() == pending));
        var occupied = result.rooms().stream().filter(room -> room.roomId() == room2).findFirst().orElseThrow();
        assertTrue(occupied.dates().get(0).events().stream().anyMatch(event ->
                "STAY".equals(event.type()) && event.stayId() == sid(arrived)));
        assertTrue(occupied.dates().get(0).events().stream().noneMatch(event ->
                "BOOKING".equals(event.type()) && event.bookingId() == arrived));
        var maintenance = result.rooms().stream().filter(room -> room.roomId() == room4).findFirst().orElseThrow();
        assertTrue(maintenance.dates().get(0).events().stream().anyMatch(event ->
                "WORK_ORDER".equals(event.type())));
        assertTrue(maintenance.dates().get(0).events().stream().anyMatch(event ->
                "UNAVAILABLE".equals(event.type())));

        var crossingMonth = timeline.read(uid("MANAGER"), arrival.withDayOfMonth(1).minusDays(1),
                7, run + "_", null, 1);
        assertEquals(7, crossingMonth.rooms().get(0).dates().size());
        assertEquals(arrival.withDayOfMonth(1), crossingMonth.rooms().get(0).dates().get(1).date());
    }

    @Test
    void exactSearchFindsEachTypeAndDoesNotGuessNumericIds() {
        long booking = createBooking("CUSTOMER");
        long occupiedBooking = stay("OTHER_CUSTOMER");
        String roomNumber = jdbc.queryForObject(
                "SELECT room_number FROM room WHERE id=?", String.class, room1);

        assertEquals("/reservations/" + booking,
                search.exact(uid("STAFF"), "BOOKING", String.valueOf(booking)).path());
        assertEquals("/stays/" + sid(occupiedBooking),
                search.exact(uid("STAFF"), "STAY", String.valueOf(sid(occupiedBooking))).path());
        assertEquals("/rooms?roomId=" + room1,
                search.exact(uid("STAFF"), "ROOM", roomNumber).path());
        assertNull(search.exact(uid("STAFF"), "BOOKING", "999999999"));
        assertThrows(com.johnny.hotel.exception.BusinessException.class,
                () -> search.exact(uid("STAFF"), "STAY", "room101"));
    }
}
