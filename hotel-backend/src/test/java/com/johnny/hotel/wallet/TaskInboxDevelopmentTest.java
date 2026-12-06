package com.johnny.hotel.wallet;

import com.johnny.hotel.task.TaskInboxService;
import com.johnny.hotel.task.TaskRequests;
import com.johnny.hotel.task.HotelTaskService;
import com.johnny.hotel.workorder.RoomWorkOrderService;
import com.johnny.hotel.workorder.WorkOrderRequests;
import com.johnny.hotel.workorder.WorkOrderSeverity;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfSystemProperty(named = "hotel.wallet.dev.tests", matches = "true")
class TaskInboxDevelopmentTest extends FinancialDevelopmentFixture {
    @Autowired TaskInboxService inbox;
    @Autowired HotelTaskService tasks;
    @Autowired RoomWorkOrderService workOrders;

    @Test
    void workOrderCanBeReadAssignedAndFoundOnSecondPage() {
        as("MANAGER");
        var order = workOrders.report(WorkOrderRequests.Report.builder()
                .roomId(room1).requestKey("inbox-work-order")
                .damageType("LIGHTING").description("Inbox fixture repair")
                .severity(WorkOrderSeverity.HIGH).blocksRoomRelease(false).build());
        as("STAFF");
        var claimable = inbox.page("claimable", 0, 3, null, null, "Inbox fixture", 1, 20);
        assertEquals(1, claimable.getTotal());
        assertTrue(claimable.getItems().get(0).getClaimable());
        as("MANAGER");
        var choices = inbox.assignees(order.getTaskId(), null);
        assertTrue(choices.stream().noneMatch(candidate ->
                candidate.getRoleCodes().contains("FINANCE")));
        var option = choices.stream()
                .filter(candidate -> candidate.getUserId().equals(uid("STAFF")))
                .findFirst().orElseThrow();
        assertFalse(option.getDisplayName().isBlank());
        tasks.assign(order.getTaskId(), TaskRequests.Assign.builder()
                .assigneeUserIds(java.util.List.of(uid("STAFF"))).build());

        as("STAFF");
        var mine = inbox.page("mine", null, 3, null, null, "Inbox fixture", 1, 20);
        assertEquals(1, mine.getTotal());
        assertEquals(order.getId(), mine.getItems().get(0).getWorkOrderId());
        assertEquals(room1, mine.getItems().get(0).getRoomId());
        assertNotNull(mine.getItems().get(0).getMyTodoId());
        tasks.updateTodo(mine.getItems().get(0).getMyTodoId(), "ACKNOWLEDGE", null);
        tasks.updateTodo(mine.getItems().get(0).getMyTodoId(), "BLOCK", "Awaiting verified replacement part");
        var blocked = inbox.detail(order.getTaskId());
        assertEquals("Awaiting verified replacement part", blocked.blockReason());
        assertEquals(uid("STAFF"), blocked.blockedBy());
        assertNotNull(blocked.blockedAt());
        assertEquals(order.getId(), blocked.context().workOrderId());
        tasks.updateTodo(mine.getItems().get(0).getMyTodoId(), "RESUME", "Part available");
        assertNull(inbox.detail(order.getTaskId()).blockReason());
        assertThrows(AccessDeniedException.class, () -> inbox.assignees(order.getTaskId(), null));

        for (int index = 0; index < 25; index++) {
            tasks.createGeneral(TaskRequests.CreateGeneral.builder()
                    .title("InboxPageProbe " + index)
                    .requestKey("inbox-probe-" + index).build());
        }
        var second = inbox.page("team", null, 1, null, null, "InboxPageProbe", 2, 20);
        assertEquals(25, second.getTotal());
        assertEquals(5, second.getItems().size());
        jdbc.update("UPDATE hotel_task SET target_role='STAFF' WHERE id=?", order.getTaskId());
        as("MANAGER");
        assertEquals(1, inbox.page("team", null, 3, "STAFF", null,
                "Inbox fixture", 1, 20).getTotal());
        assertEquals(0, inbox.page("team", null, 3, "FINANCE", null,
                "Inbox fixture", 1, 20).getTotal());
    }

    @Test
    void turnoverLinksToHousekeepingAndUnauthorizedRolesAreDenied() throws Exception {
        long booking = stay();
        clock.day(3);
        checkout(booking);
        as("STAFF");
        var turnover = inbox.page("team", null, 0, null, null, null, 1, 20).getItems().stream()
                .filter(item -> item.getTurnoverId() != null)
                .findFirst().orElseThrow();
        assertEquals(room1, turnover.getRoomId());
        assertNotNull(turnover.getRoomNumber());

        for (String role : java.util.List.of("CUSTOMER", "HR_ADMIN")) {
            as(role);
            assertThrows(AccessDeniedException.class,
                    () -> inbox.page("team", null, null, null, null, null, 1, 20));
            mvc.perform(get("/api/staff/tasks/inbox")
                    .with(authentication(auth(role)))).andExpect(status().isForbidden());
            mvc.perform(get("/api/staff/tasks/inbox/1/assignees")
                    .with(authentication(auth(role)))).andExpect(status().isForbidden());
            mvc.perform(get("/api/staff/tasks/inbox/1")
                    .with(authentication(auth(role)))).andExpect(status().isForbidden());
        }
    }
}
