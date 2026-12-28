package com.johnny.hotel.wallet;

import com.johnny.hotel.dto.ApproveBookingRequest;
import com.johnny.hotel.dto.CreateBookingRequest;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.nightaudit.NightAuditService;
import com.johnny.hotel.payroll.PayrollCommands;
import com.johnny.hotel.payroll.PayrollService;
import com.johnny.hotel.stay.StayAdjustmentRequest;
import com.johnny.hotel.stay.StayAdjustmentService;
import com.johnny.hotel.stay.StayAdjustmentType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class Phase3RemediationTest extends FinancialDevelopmentFixture {

    @Autowired PayrollService payrollService;
    @Autowired StayAdjustmentService stayAdjustments;
    @Autowired NightAuditService nightAudit;

    @Test
    void payrollMissingOrNullParamsReturn400Never500AndServiceIsNullSafe() throws Exception {
        for (String role : new String[]{"HR_ADMIN", "OWNER", "SUPER_ADMIN"}) {
            mvc.perform(put("/api/payroll/policy").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value(400))
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION_FIELD_REQUIRED"));
        }
        mvc.perform(post("/api/payroll/compensations").with(authentication(auth("HR_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FIELD_REQUIRED"));
        mvc.perform(post("/api/payroll/periods").with(authentication(auth("HR_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FIELD_REQUIRED"));
        mvc.perform(post("/api/payroll/payslips/1/adjustments").with(authentication(auth("HR_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FIELD_REQUIRED"));
        mvc.perform(post("/api/payroll/payslips/1/pay").with(authentication(auth("FINANCE")))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FIELD_REQUIRED"));

        // Direct service-level null safety (no NPE from Set.of().contains(null))
        as("HR_ADMIN");
        BusinessException polEx = assertThrows(BusinessException.class,
                () -> payrollService.policy(new PayrollCommands.PolicyWrite()));
        assertEquals("PAYROLL_ROUNDING_MODE_INVALID", polEx.getErrorCode());

        BusinessException compEx = assertThrows(BusinessException.class,
                () -> payrollService.compensation(new PayrollCommands.CompensationCreate()));
        assertEquals("REQUEST_INVALID", compEx.getErrorCode());

        BusinessException periodEx = assertThrows(BusinessException.class,
                () -> payrollService.createPeriod(new PayrollCommands.PeriodCreate()));
        assertEquals("REQUEST_INVALID", periodEx.getErrorCode());
    }

    @Test
    void staffSearchReturnsLanguageAgnosticStructuredPayload() throws Exception {
        long booking = createBooking("CUSTOMER");
        long occupiedBooking = stay("OTHER_CUSTOMER");
        long stayId = sid(occupiedBooking);
        String roomNumber = jdbc.queryForObject("SELECT room_number FROM room WHERE id=?", String.class, room1);
        String roomTypeName = jdbc.queryForObject("SELECT type_name FROM room_type WHERE id=?", String.class, type1);

        mvc.perform(get("/api/staff/search").param("type", "ROOM").param("value", roomNumber)
                        .with(authentication(auth("STAFF"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.type").value("ROOM"))
                .andExpect(jsonPath("$.data.roomNumber").value(roomNumber))
                .andExpect(jsonPath("$.data.roomTypeName").value(roomTypeName))
                .andExpect(jsonPath("$.data.floor").value(1))
                .andExpect(jsonPath("$.data.title").value(roomNumber))
                .andExpect(jsonPath("$.data.detail").value(roomTypeName));

        mvc.perform(get("/api/staff/search").param("type", "BOOKING").param("value", String.valueOf(booking))
                        .with(authentication(auth("STAFF"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.type").value("BOOKING"))
                .andExpect(jsonPath("$.data.checkInDate").value(arrival.toString()))
                .andExpect(jsonPath("$.data.checkOutDate").value(arrival.plusDays(3).toString()));

        mvc.perform(get("/api/staff/search").param("type", "STAY").param("value", String.valueOf(stayId))
                        .with(authentication(auth("STAFF"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.type").value("STAY"))
                .andExpect(jsonPath("$.data.bookingId").value(occupiedBooking));
    }

    @Test
    void sensitiveWriteEndpointsEnforceAuthZBeforeValidationAndSuperAdminMatrixHolds() throws Exception {
        // Unauthorized roles sending INVALID empty {} bodies MUST receive 403 AUTH_FORBIDDEN before @Valid 400
        for (String role : new String[]{"CUSTOMER", "STAFF", "HR_ADMIN", "FINANCE"}) {
            mvc.perform(post("/api/admin/room-types").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
            mvc.perform(post("/api/admin/night-audit/execute").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
            mvc.perform(post("/api/admin/cms/pages").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
        }
        for (String role : new String[]{"CUSTOMER", "STAFF", "HR_ADMIN", "MANAGER"}) {
            mvc.perform(post("/api/cashier/drawers").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
            mvc.perform(post("/api/finance/ar/accounts").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
            mvc.perform(post("/api/payroll/payslips/1/pay").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
        }
        for (String role : new String[]{"CUSTOMER", "STAFF", "FINANCE", "MANAGER"}) {
            mvc.perform(put("/api/payroll/policy").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
        }
        for (String role : new String[]{"CUSTOMER", "STAFF", "HR_ADMIN", "FINANCE", "MANAGER"}) {
            mvc.perform(post("/api/admin/reservation-policies").with(authentication(auth(role)))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("AUTH_FORBIDDEN"));
        }

        // Unauthenticated requests MUST receive 401 AUTH_UNAUTHORIZED
        mvc.perform(post("/api/admin/room-types").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH_UNAUTHORIZED"));

        // SUPER_ADMIN RBAC Matrix: authorized across sensitive internal read & write routes, blocked on customer public surface
        for (String readPath : new String[]{
                "/api/admin/bookings",
                "/api/admin/room-types",
                "/api/admin/business-date",
                "/api/finance/ar/accounts",
                "/api/payroll/policy",
                "/api/admin/cms/pages",
                "/api/admin/audit-logs",
                "/api/admin/users/pending",
                "/api/work-orders"
        }) {
            mvc.perform(get(readPath).with(authentication(auth("SUPER_ADMIN"))))
                    .andExpect(status().isOk());
        }
        for (String writePath : new String[]{
                "/api/admin/room-types",
                "/api/cashier/drawers",
                "/api/admin/night-audit/execute",
                "/api/finance/ar/accounts",
                "/api/admin/reservation-policies",
                "/api/admin/cms/pages"
        }) {
            mvc.perform(post(writePath).with(authentication(auth("SUPER_ADMIN")))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/public/customer/wallet").with(authentication(auth("SUPER_ADMIN"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void fourPreviouslyUncodedBusinessBlockersNowEmitStableErrorCodes() {
        // 1. Unconfirmed guest registration blocking check-in -> CHECKIN_GUEST_REGISTRATION
        long b1 = createBooking("CUSTOMER");
        var ap = new ApproveBookingRequest();
        ap.setAssignedRoomId(room1);
        bookings.approveBooking(b1, ap, uid("MANAGER"));
        BusinessException guestRegEx = assertThrows(BusinessException.class,
                () -> bookings.checkIn(b1, uid("MANAGER")));
        // Note: when no primary guest added yet vs added-but-unconfirmed: test added-but-unconfirmed directly
        var p = com.johnny.hotel.guest.GuestRequests.Profile.builder()
                .firstName("Unconf").lastName("Guest").nationality("CA")
                .documentType("PASSPORT").documentNumber(run + "-UNCONF").build();
        guests.addToBooking(b1, com.johnny.hotel.guest.GuestRequests.Add.builder()
                .role(com.johnny.hotel.guest.GuestRole.PRIMARY).profile(p).build(), uid("MANAGER"));
        BusinessException unconfEx = assertThrows(BusinessException.class,
                () -> bookings.checkIn(b1, uid("MANAGER")));
        assertEquals("CHECKIN_GUEST_REGISTRATION", unconfEx.getErrorCode());

        // Now confirm & check-in to test extension & early checkout error codes
        guests.confirm(b1, uid("MANAGER"));
        bookings.checkIn(b1, uid("MANAGER"));
        long stayId = sid(b1);

        // 2. Multi-night extension jump (>1 night) -> STAY_EXTENSION_ONE_NIGHT_ONLY
        as("MANAGER");
        var extReq = new StayAdjustmentRequest();
        extReq.setType(StayAdjustmentType.EXTENSION);
        extReq.setNewEnd(arrival.plusDays(5)); // contracted end is arrival+3, jumping +2 nights
        extReq.setRequestKey(run + "_ext_multi");
        extReq.setReason("Multi night jump");
        BusinessException extEx = assertThrows(BusinessException.class,
                () -> stayAdjustments.apply(stayId, extReq));
        assertEquals("STAY_EXTENSION_ONE_NIGHT_ONLY", extEx.getErrorCode());

        // 3. Early checkout with invalid explicit newEnd -> STAY_EARLY_CHECKOUT_DATE_INVALID
        var earlyReq = new StayAdjustmentRequest();
        earlyReq.setType(StayAdjustmentType.EARLY_CHECKOUT);
        earlyReq.setNewEnd(arrival);
        earlyReq.setRequestKey(run + "_early_inv");
        earlyReq.setReason("Invalid explicit date");
        BusinessException earlyEx = assertThrows(BusinessException.class,
                () -> stayAdjustments.apply(stayId, earlyReq));
        assertEquals("STAY_EARLY_CHECKOUT_DATE_INVALID", earlyEx.getErrorCode());

        // 4. Night Audit advancing beyond hotel date -> NIGHT_AUDIT_DATE_BEYOND_HOTEL_DATE
        BusinessException naEx = assertThrows(BusinessException.class,
                () -> nightAudit.execute(run + "_na_future", uid("MANAGER")));
        assertEquals("NIGHT_AUDIT_DATE_BEYOND_HOTEL_DATE", naEx.getErrorCode());
    }

    @Test
    void rateUpdateTakesEffectForNewQuotesAndBookingsWhileOriginalLockedBookingIsUnchanged() throws Exception {
        // Create Booking 1 before rate change (3 nights @ 100.00 = 300.00)
        long b1 = createBooking("CUSTOMER");
        BigDecimal b1Before = jdbc.queryForObject("SELECT total_price FROM booking WHERE id=?", BigDecimal.class, b1);
        assertEquals(0, new BigDecimal("300.00").compareTo(b1Before));

        // Raise rate on arrival date from 100.00 -> 180.00 via real HTTP PUT
        mvc.perform(put("/api/admin/room-types/" + type1 + "/rates/" + arrival)
                        .with(authentication(auth("MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"price\":180.00,\"rateSource\":\"MANUAL\"}"))
                .andExpect(status().isOk());

        // 1. Original Booking 1 stays locked at 300.00
        BigDecimal b1After = jdbc.queryForObject("SELECT total_price FROM booking WHERE id=?", BigDecimal.class, b1);
        assertEquals(0, new BigDecimal("300.00").compareTo(b1After));

        // 2. Public quote API reflects new rate immediately (180 + 100 + 100 = 380.00)
        mvc.perform(get("/api/public/catalog/quote")
                        .param("roomTypeId", String.valueOf(type1))
                        .param("checkInDate", arrival.toString())
                        .param("checkOutDate", arrival.plusDays(3).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalPrice").value(380.0));

        // 3. New Booking 2 created after rate change locks at 380.00
        fundReservation("OTHER_CUSTOMER");
        var req = new CreateBookingRequest();
        req.setRequestKey(run + "_newprice_" + UUID.randomUUID().toString().replace("-", "").substring(0, 6));
        req.setRoomTypeId(type1);
        req.setGuestCount(2);
        req.setCheckInDate(arrival);
        req.setCheckOutDate(arrival.plusDays(3));
        long b2 = bookings.createBooking(req, uid("OTHER_CUSTOMER")).getId();
        bookingIds.add(b2);
        BigDecimal b2Total = jdbc.queryForObject("SELECT total_price FROM booking WHERE id=?", BigDecimal.class, b2);
        assertEquals(0, new BigDecimal("380.00").compareTo(b2Total));
    }
}
