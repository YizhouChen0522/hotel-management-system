package com.johnny.hotel.wallet;

import com.johnny.hotel.workforce.AttendanceService;
import com.johnny.hotel.workforce.EmployeeReadController;
import com.johnny.hotel.workforce.LeaveService;
import com.johnny.hotel.workforce.WorkforceRequests;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class WorkforceHrIsolatedTest extends WalletDevelopmentFixture {
    @Autowired EmployeeReadController employees;
    @Autowired AttendanceService attendance;
    @Autowired LeaveService leave;

    @Test
    void employeeReadAttendanceAndLeaveStayWithinRoleBoundaries() throws Exception {
        as("HR_ADMIN");
        var page = employees.page("", 1, "STAFF", 1, 20).getData();
        assertTrue(page.getItems().stream().anyMatch(item -> item.getId().equals(uid("STAFF"))));
        assertTrue(page.getItems().stream().noneMatch(item -> item.getId().equals(uid("CUSTOMER"))));
        assertNotNull(employees.detail(uid("STAFF")).getData());
        long pendingEmployeeId = users.registerEmployee(employeeRequest("STAFF")).getId();
        assertTrue(employees.page("", 2, "STAFF", 1, 20).getData().getItems()
            .stream().anyMatch(item -> item.getId().equals(pendingEmployeeId)));

        mvc.perform(get("/api/workforce/employees").with(authentication(auth("CUSTOMER"))))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/workforce/employees").with(authentication(auth("STAFF"))))
            .andExpect(status().isForbidden());

        as("STAFF");
        var checkedIn = attendance.checkIn(run + "-check-in", "127.0.0.1", "JUnit");
        assertEquals(checkedIn.getId(), attendance.current().getId());
        assertEquals(checkedIn.getId(), attendance.checkOut(run + "-check-out", "127.0.0.1", "JUnit").getId());
        assertEquals(1, attendance.mine(null, null, 1, 20).getTotal());

        as("HR_ADMIN");
        var typeInput = new WorkforceRequests.LeaveTypeWrite();
        typeInput.setCode(run + "UNPAID");
        typeInput.setName("UAT unpaid");
        typeInput.setUnit("HOUR");
        typeInput.setPaidTreatment("UNPAID");
        typeInput.setActive(true);
        long typeId = leave.writeType(null, typeInput).getId();
        jdbc.update("INSERT INTO department(name,status) VALUES(?,1)", run + "HR");
        long departmentId = jdbc.queryForObject("SELECT id FROM department WHERE name=?", Long.class, run + "HR");
        jdbc.update("UPDATE sys_user SET department_id=? WHERE id IN (?,?)",
            departmentId, uid("STAFF"), uid("MANAGER"));
        jdbc.update("UPDATE department SET manager_user_id=? WHERE id=?", uid("MANAGER"), departmentId);

        as("STAFF");
        var correctionInput = new WorkforceRequests.CorrectionCreate();
        correctionInput.setSessionId(checkedIn.getId());
        correctionInput.setCorrectionType("ADJUST_CHECK_OUT");
        correctionInput.setRequestedCheckOut(checkedIn.getEffectiveCheckIn().plusHours(2));
        correctionInput.setReason("Isolated attendance correction");
        correctionInput.setRequestKey(run + "-correction");
        var correction = attendance.requestCorrection(correctionInput);
        as("MANAGER");
        assertTrue(attendance.corrections(true, null, 1, 20).getItems().stream()
            .anyMatch(item -> item.getId().equals(correction.getId())));
        assertEquals(1, attendance.decideCorrection(correction.getId(), true, "Verified").getStatus());

        as("STAFF");
        var request = new WorkforceRequests.LeaveCreate();
        request.setLeaveTypeId(typeId);
        request.setStartAt(LocalDateTime.now(hotelClock).plusDays(10));
        request.setEndAt(LocalDateTime.now(hotelClock).plusDays(10).plusHours(2));
        request.setRequestedAmount(new BigDecimal("2"));
        request.setReason("HR isolated test");
        request.setRequestKey(run + "-leave");
        var draft = leave.create(request);
        assertEquals(0, draft.getStatus());
        var submitted = leave.submit(draft.getId());
        assertEquals(1, submitted.getStatus());
        assertEquals(uid("MANAGER"), submitted.getApproverUserIdSnapshot());
        as("MANAGER");
        assertTrue(leave.pending(1, 20).getItems().stream()
            .anyMatch(item -> item.getId().equals(draft.getId())));
        assertEquals(2, leave.decide(draft.getId(), true, "Approved in isolated test").getStatus());
        as("STAFF");
        assertEquals(2, leave.detail(draft.getId()).getStatus());
    }
}
