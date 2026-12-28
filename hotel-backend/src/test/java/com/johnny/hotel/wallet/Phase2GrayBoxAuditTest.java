package com.johnny.hotel.wallet;

import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.cashier.CashierModels;
import com.johnny.hotel.cashier.CashierService;
import com.johnny.hotel.config.HotelRedisProperties;
import com.johnny.hotel.config.ResilientRedisCacheManager;
import com.johnny.hotel.dto.ApproveBookingRequest;
import com.johnny.hotel.dto.RecordPaymentRequest;
import com.johnny.hotel.entity.Booking;
import com.johnny.hotel.entity.Room;
import com.johnny.hotel.entity.RoomType;
import com.johnny.hotel.enums.RefundStatus;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.financeexpense.ExpenseCategory;
import com.johnny.hotel.financeexpense.ExpenseCommands;
import com.johnny.hotel.financeexpense.HotelExpenseService;
import com.johnny.hotel.group.GroupMapper;
import com.johnny.hotel.group.GroupModels;
import com.johnny.hotel.group.GroupRequests;
import com.johnny.hotel.group.GroupReservationService;
import com.johnny.hotel.group.RoomTypeCapacityGuard;
import com.johnny.hotel.guest.GuestRequests;
import com.johnny.hotel.guest.GuestRole;
import com.johnny.hotel.guest.GuestService;
import com.johnny.hotel.mapper.RoomMapper;
import com.johnny.hotel.mapper.RoomTypeMapper;
import com.johnny.hotel.mapper.SysRoleMapper;
import com.johnny.hotel.mapper.SysUserMapper;
import com.johnny.hotel.nightaudit.NightAuditService;
import com.johnny.hotel.payment.PaymentRequests;
import com.johnny.hotel.payment.PaymentWebhookService;
import com.johnny.hotel.payment.RawPaymentWebhook;
import com.johnny.hotel.payment.ReservationCheckoutService;
import com.johnny.hotel.payment.PaymentAttemptService;
import com.johnny.hotel.security.AuthRateLimiter;
import com.johnny.hotel.security.AuthenticationSurface;
import com.johnny.hotel.security.JwtAuthenticationFilter;
import com.johnny.hotel.security.JwtRevocationService;
import com.johnny.hotel.service.BookingService;
import com.johnny.hotel.service.FolioQueryService;
import com.johnny.hotel.service.PaymentService;
import com.johnny.hotel.util.JwtUtil;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Phase 2 Systematic Gray-Box Audit Suite.
 * Runs exclusively against an isolated disposable MySQL schema (IsolatedWalletDatabase)
 * and a unique Redis key prefix (never touches hotel_management or runs FLUSHDB).
 */
@TestPropertySource(properties = "hotel.payments.mock.webhook-secret=phase2-isolated-mock-webhook-secret-012345")
@Import(Phase2GrayBoxAuditTest.ClockConfig.class)
class Phase2GrayBoxAuditTest extends WalletDevelopmentFixture {

    @TestConfiguration
    static class ClockConfig {
        @Bean
        @Primary
        com.johnny.hotel.support.MutableHotelClock mutableHotelClock() {
            return new com.johnny.hotel.support.MutableHotelClock();
        }
    }

    @Autowired private com.johnny.hotel.support.MutableHotelClock mutableClock;

    @Autowired private com.johnny.hotel.stay.StayAdjustmentService stayAdjustments;
    @Autowired private BookingService bookings;
    @Autowired private GuestService guests;
    @Autowired private PaymentService payments;
    @Autowired private FolioQueryService folioQueries;
    @Autowired private RefundService refundService;
    @Autowired private CashierService cashier;
    @Autowired private HotelExpenseService expenses;
    @Autowired private NightAuditService nightAudit;
    @Autowired private BusinessDateService businessDateService;
    @Autowired private RoomTypeMapper roomTypes;
    @Autowired private RoomMapper rooms;
    @Autowired private GroupMapper groupMapper;
    @Autowired private GroupReservationService groupService;
    @Autowired private RoomTypeCapacityGuard capacityGuard;
    @Autowired private ReservationCheckoutService checkoutService;
    @Autowired private PaymentAttemptService attemptService;
    @Autowired private PaymentWebhookService webhookService;
    @Autowired private JwtRevocationService jwtRevocation;
    @Autowired private HotelRedisProperties redisProperties;
    @Autowired private CacheManager cacheManager;

    private String loginJwt(String roleKey, boolean customerSurface) {
        long userId = uid(roleKey);
        String email = jdbc.queryForObject("SELECT email FROM sys_user WHERE id=?", String.class, userId);
        String username = jdbc.queryForObject("SELECT username FROM sys_user WHERE id=?", String.class, userId);
        List<String> roles = jdbc.queryForList(
                "SELECT r.role_code FROM sys_role r JOIN sys_user_role ur ON ur.role_id=r.id WHERE ur.user_id=?",
                String.class, userId);
        return jwt.generateToken(userId, email, username, roles,
                customerSurface ? AuthenticationSurface.CUSTOMER_PUBLIC : AuthenticationSurface.PMS_INTERNAL);
    }

    private RoomType createTestRoomType(String name, String price, int roomCount) {
        RoomType rt = RoomType.builder()
                .typeName(name + "_" + UUID.randomUUID().toString().substring(0, 6))
                .description("Phase 2 isolated room type")
                .basePrice(new BigDecimal(price))
                .capacity(2)
                .status(1)
                .build();
        roomTypes.insert(rt);
        for (int i = 1; i <= roomCount; i++) {
            rooms.insert(Room.builder()
                    .roomNumber("P2-" + rt.getId() + "-" + i)
                    .roomTypeId(rt.getId())
                    .floor(2)
                    .status(1)
                    .build());
        }
        return rt;
    }

    private void syncBusinessDateToHotelDate() {
        LocalDate hotelDate = LocalDate.now(hotelClock);
        jdbc.update("UPDATE hotel_business_date_control SET business_date=?, state='OPEN' WHERE id=1", hotelDate);
        Cache c = cacheManager.getCache("businessDateCurrent");
        if (c != null) {
            c.clear();
        }
        Integer activePolicy = jdbc.queryForObject("SELECT COUNT(*) FROM reservation_policy WHERE status=1", Integer.class);
        if (activePolicy == null || activePolicy == 0) {
            jdbc.update(
                    "INSERT INTO reservation_policy(version_no,name,status,created_by,activated_by) VALUES(1,?,1,?,?)",
                    "Phase2 Isolated Policy", uid("OWNER"), uid("OWNER"));
            Long policyId = jdbc.queryForObject(
                    "SELECT id FROM reservation_policy WHERE status=1 ORDER BY id DESC LIMIT 1", Long.class);
            jdbc.update(
                    "INSERT INTO reservation_policy_band(policy_id,min_lead_days,max_lead_days,refund_percent) VALUES(?,0,NULL,100)",
                    policyId);
        }
    }

    private void fundWallet(String actorKey, String amountStr) {
        as(actorKey);
        var req = service.createTopUp(wid(actorKey), amount(amountStr, "p2-tu-" + UUID.randomUUID()));
        as("FINANCE");
        service.confirm(req.walletId(), req.id(), decision("p2-tu-ok-" + UUID.randomUUID()));
    }

    private Long createPortalWalletBooking(String customerKey, Long roomTypeId, LocalDate in, LocalDate out) {
        as(customerKey);
        var req = new com.johnny.hotel.dto.CreateBookingRequest();
        req.setRoomTypeId(roomTypeId);
        req.setCheckInDate(in);
        req.setCheckOutDate(out);
        req.setGuestCount(1);
        req.setRequestKey("p2-bk-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        return bookings.createBooking(req, uid(customerKey)).getId();
    }

    private void registerPrimaryGuest(Long bookingId, String staffKey) {
        as(staffKey);
        var profile = GuestRequests.Profile.builder()
                .firstName("Phase2").lastName("Guest").nationality("CN")
                .documentType("PASSPORT").documentNumber("P2-" + bookingId)
                .build();
        guests.addToBooking(bookingId, GuestRequests.Add.builder().role(GuestRole.PRIMARY).profile(profile).build(), uid(staffKey));
        guests.confirm(bookingId, uid(staffKey));
    }

    @Test
    void dbImmutabilityTriggersAndV70MakerCheckerEnforcement() {
        syncBusinessDateToHotelDate();
        LocalDate today = businessDateService.current().getBusinessDate();
        fundWallet("CUSTOMER", "2000.00");

        // 1. wallet_transaction BEFORE UPDATE + V71 BEFORE DELETE immutability triggers
        Long wtId = jdbc.queryForObject("SELECT MAX(id) FROM wallet_transaction WHERE wallet_id=?", Long.class, wid("CUSTOMER"));
        assertNotNull(wtId);
        assertThrows(DataAccessException.class, () -> jdbc.update("UPDATE wallet_transaction SET amount=1 WHERE id=?", wtId));
        assertThrows(DataAccessException.class, () -> jdbc.update("DELETE FROM wallet_transaction WHERE id=?", wtId));

        // 2. Booking -> check-in -> folio_item & payment immutability
        RoomType rt = createTestRoomType("P2Trigger", "200.00", 1);
        Long roomId = jdbc.queryForObject("SELECT id FROM room WHERE room_type_id=? LIMIT 1", Long.class, rt.getId());
        Long bookingId = createPortalWalletBooking("CUSTOMER", rt.getId(), today, today.plusDays(1));
        as("OWNER");
        ApproveBookingRequest app = new ApproveBookingRequest();
        app.setAssignedRoomId(roomId);
        bookings.approveBooking(bookingId, app, uid("OWNER"));
        registerPrimaryGuest(bookingId, "OWNER");
        bookings.checkIn(bookingId, uid("OWNER"));

        Long folioId = jdbc.queryForObject("SELECT f.id FROM folio f JOIN stay s ON s.id=f.stay_id WHERE s.booking_id=?", Long.class, bookingId);
        Long itemId = jdbc.queryForObject("SELECT MAX(id) FROM folio_item WHERE folio_id=?", Long.class, folioId);
        Long payId = jdbc.queryForObject("SELECT MAX(id) FROM payment WHERE folio_id=?", Long.class, folioId);
        assertNotNull(itemId);
        assertNotNull(payId);
        assertThrows(DataAccessException.class, () -> jdbc.update("UPDATE folio_item SET amount=1 WHERE id=?", itemId));
        assertThrows(DataAccessException.class, () -> jdbc.update("DELETE FROM folio_item WHERE id=?", itemId));
        assertThrows(DataAccessException.class, () -> jdbc.update("UPDATE payment SET amount=1 WHERE id=?", payId));
        assertThrows(DataAccessException.class, () -> jdbc.update("DELETE FROM payment WHERE id=?", payId));
        Long dpId = jdbc.queryForObject("SELECT MAX(dp.id) FROM deposit_payment dp JOIN reservation_deposit_account a ON a.id=dp.account_id WHERE a.booking_id=?", Long.class, bookingId);
        Long dtId = jdbc.queryForObject("SELECT MAX(dt.id) FROM deposit_transfer dt JOIN reservation_deposit_account a ON a.id=dt.account_id WHERE a.booking_id=?", Long.class, bookingId);
        assertThrows(DataAccessException.class, () -> jdbc.update("DELETE FROM deposit_payment WHERE id=?", dpId));
        assertThrows(DataAccessException.class, () -> jdbc.update("DELETE FROM deposit_transfer WHERE id=?", dtId));

        // 3. Overpay slightly via CREDIT_CARD to create credit balance, then verify V70 triggers:
        //    - HR_ADMIN blocked at DB trigger level
        //    - STAFF allowed to insert PENDING refund
        //    - Self-approval (processed_by = requested_by) blocked at DB trigger level
        as("OWNER");
        payments.recordPayment(folioId, RecordPaymentRequest.builder()
                .amount(new BigDecimal("50.00")).paymentMethod("CREDIT_CARD")
                .referenceNo("P2-CARD").idempotencyKey(UUID.randomUUID().toString()).build(), uid("OWNER"));

        Long hrId = uid("HR_ADMIN");
        Long staffId = uid("STAFF");
        Long custId = uid("CUSTOMER");
        Long walletId = wid("CUSTOMER");

        // HR_ADMIN must be blocked by V70 refund_insert_guard
        assertThrows(DataAccessException.class, () -> jdbc.update(
                "INSERT INTO refund(folio_id,booking_id,user_id,wallet_id,currency,amount,status,destination,requested_by,request_key,reason) "
                        + "VALUES(?,?,?,?,'CNY',10.00,0,'HOTEL_WALLET',?,?,?)",
                folioId, bookingId, custId, walletId, hrId, "p2-hr-ref-" + UUID.randomUUID(), "HR attempt"));

        // STAFF allowed to insert PENDING refund by V70 refund_insert_guard
        as("STAFF");
        RefundVO staffRefund = refundService.create(folioId, RefundRequests.Create.builder()
                .amount(new BigDecimal("50.00")).requestKey("p2-st-ref-" + UUID.randomUUID()).reason("Staff initiated").build());
        assertEquals(staffId, staffRefund.requestedBy());
        assertEquals(RefundStatus.PENDING, staffRefund.status());

        // DB trigger refund_update_guard must reject processed_by = requested_by (Maker-Checker)
        assertThrows(DataAccessException.class, () -> jdbc.update(
                "UPDATE refund SET status=1, processed_by=?, processed_time=UTC_TIMESTAMP(), process_reason='self', process_request_key=? WHERE id=?",
                staffId, "p2-self-upd-" + UUID.randomUUID(), staffRefund.id()));

        // Cross-person approval by FINANCE succeeds and preserves wallet conservation
        as("FINANCE");
        RefundVO confirmed = refundService.confirm(folioId, staffRefund.id(), RefundRequests.Process.builder()
                .requestKey("p2-fin-ok-" + UUID.randomUUID()).reason("Finance cross-check").build());
        assertEquals(RefundStatus.SUCCESS, confirmed.status());
        assertThrows(DataAccessException.class, () -> jdbc.update("DELETE FROM refund WHERE id=?", staffRefund.id()));
        invariant(walletId);
    }

    @Test
    void rbacEightRoleMatrixAndCustomerIdorNoEnumerationAndJwtSecurity() throws Exception {
        mutableClock.at(java.time.LocalDateTime.now(mutableClock.getZone()));
        syncBusinessDateToHotelDate();
        LocalDate today = businessDateService.current().getBusinessDate();
        fundWallet("CUSTOMER", "1000.00");
        RoomType rt = createTestRoomType("P2Rbac", "180.00", 2);
        Long bookingA = createPortalWalletBooking("CUSTOMER", rt.getId(), today.plusDays(2), today.plusDays(3));

        String custAToken = loginJwt("CUSTOMER", true);
        String custBToken = loginJwt("OTHER_CUSTOMER", true);
        String staffToken = loginJwt("STAFF", false);
        String finToken = loginJwt("FINANCE", false);
        String hrToken = loginJwt("HR_ADMIN", false);
        String mgrToken = loginJwt("MANAGER", false);
        String ownerToken = loginJwt("OWNER", false);
        String adminToken = loginJwt("SUPER_ADMIN", false);

        // Clear thread-local SecurityContext before HTTP MockMvc tests so anonymous/Bearer headers are evaluated cleanly
        SecurityContextHolder.clearContext();

        // 1. Anonymous blocked on protected endpoints (clear MockMvc SecurityContext explicitly with anonymous())
        mvc.perform(get("/api/staff/finance/overview").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous()))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/public/customer/wallet").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous()))
                .andExpect(status().isUnauthorized());

        // 2. Cross-surface isolation: Customer token cannot access internal API; Staff token cannot access customer portal API
        mvc.perform(get("/api/admin/bookings").header("Authorization", "Bearer " + custAToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/public/customer/wallet").header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());

        // 3. Role matrix on sensitive internal endpoints
        mvc.perform(get("/api/staff/finance/overview").header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/finance/overview").header("Authorization", "Bearer " + hrToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/finance/overview").header("Authorization", "Bearer " + mgrToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/finance/overview").header("Authorization", "Bearer " + finToken)).andExpect(status().isOk());
        mvc.perform(get("/api/staff/finance/overview").header("Authorization", "Bearer " + ownerToken)).andExpect(status().isOk());

        mvc.perform(get("/api/payroll/periods").header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/payroll/periods").header("Authorization", "Bearer " + hrToken)).andExpect(status().isOk());
        mvc.perform(get("/api/payroll/periods").header("Authorization", "Bearer " + finToken)).andExpect(status().isOk());

        mvc.perform(get("/api/workforce/employees").header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/workforce/employees").header("Authorization", "Bearer " + finToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/workforce/employees").header("Authorization", "Bearer " + hrToken)).andExpect(status().isOk());

        mvc.perform(get("/api/cashier/shifts").header("Authorization", "Bearer " + hrToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/cashier/shifts").header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/cashier/shifts/mine").header("Authorization", "Bearer " + staffToken)).andExpect(status().isOk());
        mvc.perform(get("/api/cashier/shifts").header("Authorization", "Bearer " + finToken)).andExpect(status().isOk());

        mvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());

        // 4. Customer IDOR & anti-enumeration: Customer B accessing Customer A's booking/deposit/cancel returns 404 (not 403)
        mvc.perform(get("/api/public/customer/bookings/{id}", bookingA).header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isOk());
        mvc.perform(get("/api/public/customer/bookings/{id}", bookingA).header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/public/customer/bookings/{id}", 999999999L).header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/public/customer/bookings/{id}/deposit", bookingA).header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/public/customer/bookings/{id}/cancel", bookingA).header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isNotFound());

        // 5. JWT tamper / alg=none / active logout blacklist
        String tampered = staffToken.substring(0, staffToken.lastIndexOf('.') + 1) + "invalidSignatureTampered";
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + tampered))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH_UNAUTHORIZED"));

        String algNone = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxIiwidXNlcklkIjoxLCJyb2xlcyI6WyJTVVBFUl9BRE1JTiJdfQ.";
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + algNone))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + staffToken)).andExpect(status().isOk());
        mvc.perform(post("/api/internal/auth/logout").header("Authorization", "Bearer " + staffToken)).andExpect(status().isOk());
        assertTrue(Boolean.TRUE.equals(redis.hasKey(jwtRevocation.key(staffToken))));
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH_UNAUTHORIZED"));
    }

    @Test
    void inventoryConcurrencyLastRoomAndSameDayCheckoutReleaseAndGroupBlock() throws Exception {
        syncBusinessDateToHotelDate();
        LocalDate today = businessDateService.current().getBusinessDate();
        fundWallet("CUSTOMER", "5000.00");

        // 1. 6-way concurrent approval contention on a 1-room room type -> exactly 1 succeeds
        RoomType singleRt = createTestRoomType("P2SingleRoom", "150.00", 1);
        Long singleRoomId = jdbc.queryForObject("SELECT id FROM room WHERE room_type_id=? LIMIT 1", Long.class, singleRt.getId());
        List<Long> competingBookings = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            competingBookings.add(createPortalWalletBooking("CUSTOMER", singleRt.getId(), today.plusDays(5), today.plusDays(6)));
        }

        ExecutorService pool = Executors.newFixedThreadPool(6);
        CountDownLatch ready = new CountDownLatch(6);
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<Boolean>> futures = new ArrayList<>();
            for (Long bid : competingBookings) {
                futures.add(pool.submit(() -> {
                    as("OWNER");
                    ready.countDown();
                    go.await(5, TimeUnit.SECONDS);
                    try {
                        ApproveBookingRequest req = new ApproveBookingRequest();
                        req.setAssignedRoomId(singleRoomId);
                        bookings.approveBooking(bid, req, uid("OWNER"));
                        return true;
                    } catch (RuntimeException ex) {
                        return false;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            go.countDown();
            int winners = 0;
            for (Future<Boolean> f : futures) {
                if (Boolean.TRUE.equals(f.get(20, TimeUnit.SECONDS))) {
                    winners++;
                }
            }
            assertEquals(1, winners, "Exactly 1 concurrent approval must win the last physical room");
        } finally {
            pool.shutdownNow();
        }

        // 2. Same-day checked-out stay frees inventory in GroupMapper.lockedNormalCommitments
        RoomType sameDayRt = createTestRoomType("P2SameDay", "160.00", 1);
        Long sameDayRoomId = jdbc.queryForObject("SELECT id FROM room WHERE room_type_id=? LIMIT 1", Long.class, sameDayRt.getId());
        Long b1 = createPortalWalletBooking("CUSTOMER", sameDayRt.getId(), today, today.plusDays(1));
        as("OWNER");
        ApproveBookingRequest a1 = new ApproveBookingRequest();
        a1.setAssignedRoomId(sameDayRoomId);
        bookings.approveBooking(b1, a1, uid("OWNER"));
        registerPrimaryGuest(b1, "OWNER");
        bookings.checkIn(b1, uid("OWNER"));
        // Same-day departure requires explicit EARLY_CHECKOUT adjustment per StayCheckoutRules
        Long s1 = jdbc.queryForObject("SELECT id FROM stay WHERE booking_id=?", Long.class, b1);
        stayAdjustments.apply(s1, com.johnny.hotel.stay.StayAdjustmentRequest.builder()
                .type(com.johnny.hotel.stay.StayAdjustmentType.EARLY_CHECKOUT)
                .reason("Same-day departure for capacity release audit")
                .requestKey("p2-ec-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14))
                .build());
        Long f1 = jdbc.queryForObject("SELECT id FROM folio WHERE stay_id=?", Long.class, s1);
        BigDecimal bal1 = jdbc.queryForObject("SELECT balance_amount FROM folio WHERE id=?", BigDecimal.class, f1);
        if (bal1 != null && bal1.signum() < 0) {
            as("STAFF");
            RefundVO r1 = refundService.create(f1, RefundRequests.Create.builder()
                    .amount(bal1.abs()).requestKey("p2-sd-ref-" + UUID.randomUUID()).reason("Early checkout refund").build());
            as("FINANCE");
            refundService.confirm(f1, r1.id(), RefundRequests.Process.builder()
                    .requestKey("p2-sd-ok-" + UUID.randomUUID()).reason("Finance confirm").build());
        }
        as("OWNER");
        bookings.checkOut(b1, uid("OWNER"));
        // Verify GroupMapper no longer counts checked-out stay b1 as consuming capacity
        assertEquals(0, groupMapper.normalCommitted(sameDayRt.getId(), today, today.plusDays(1)));

        // 3. Group Block + individual capacity conservation (3 physical rooms: 2 group + 2 individual -> at most 1 individual allowed)
        RoomType grpRt = createTestRoomType("P2GroupCap", "220.00", 3);
        LocalDate gStart = today.plusDays(12);
        LocalDate gEnd = today.plusDays(13);
        as("MANAGER");
        GroupRequests.Create createGrp = new GroupRequests.Create();
        createGrp.setGroupCode("P2G-" + UUID.randomUUID().toString().substring(0, 6));
        createGrp.setGroupName("P2 Conference Group");
        createGrp.setGroupType("CORPORATE");
        createGrp.setOrganizerName("Org");
        createGrp.setContactPhone("13800000000");
        createGrp.setContactEmail("org@example.com");
        createGrp.setArrivalDate(gStart);
        createGrp.setDepartureDate(gEnd);
        createGrp.setCurrency("CNY");
        createGrp.setBookingSource("DIRECT");
        createGrp.setNotes("Phase 2 test");
        GroupModels.Group grp = groupService.create(createGrp);

        GroupRequests.Block blk = new GroupRequests.Block();
        blk.setRoomTypeId(grpRt.getId());
        blk.setStartDate(gStart);
        blk.setEndDate(gEnd);
        blk.setQuantity(2);
        blk.setRateMode("NEGOTIATED_RATE");
        blk.setNegotiatedRate(new BigDecimal("200.00"));
        blk.setCutOffDate(gStart.minusDays(1));
        groupService.addBlock(grp.getId(), blk);
        groupService.confirm(grp.getId());

        RoomTypeCapacityGuard.Capacity cap = new TransactionTemplate(txManager)
                .execute(s -> capacityGuard.lockAndRead(grpRt.getId(), gStart, gEnd));
        assertNotNull(cap);
        assertEquals(3, cap.physical());
        assertEquals(2, cap.groupCommitted());
        assertEquals(1, cap.availableForMarket());
    }

    @Test
    void financialConservationPriceSnapshotImmutabilityAndConcurrentIdempotency() throws Exception {
        syncBusinessDateToHotelDate();
        LocalDate today = businessDateService.current().getBusinessDate();
        fundWallet("CUSTOMER", "3000.00");

        // 1. Price snapshot immutability: base_price changes after booking do NOT alter locked nightly snapshot
        RoomType rt = createTestRoomType("P2Snap", "250.00", 1);
        Long bId = createPortalWalletBooking("CUSTOMER", rt.getId(), today.plusDays(3), today.plusDays(5));
        BigDecimal lockedTotal = jdbc.queryForObject("SELECT total_price FROM booking WHERE id=?", BigDecimal.class, bId);
        assertEquals(0, new BigDecimal("500.00").compareTo(lockedTotal));

        // Double the room type base price in DB
        jdbc.update("UPDATE room_type SET base_price=999.00 WHERE id=?", rt.getId());
        BigDecimal stillLocked = jdbc.queryForObject("SELECT SUM(rate_amount) FROM booking_nightly_rate WHERE booking_id=?", BigDecimal.class, bId);
        assertEquals(0, new BigDecimal("500.00").compareTo(stillLocked));

        // 2. 5-way concurrent HotelExpense idempotency -> exactly 1 DB record
        String expKey = "p2-exp-idem-" + UUID.randomUUID();
        ExecutorService pool = Executors.newFixedThreadPool(5);
        try {
            List<Future<Long>> futures = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                futures.add(pool.submit(() -> {
                    as("FINANCE");
                    try {
                        var cmd = new ExpenseCommands.Create(
                                new BigDecimal("88.88"), "CNY", ExpenseCategory.SUPPLIES,
                                "Phase 2 idempotency", null, today, today, null, null, null, expKey);
                        return expenses.create(cmd, uid("FINANCE")).getId();
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            List<Long> ids = new ArrayList<>();
            for (Future<Long> f : futures) {
                ids.add(f.get(20, TimeUnit.SECONDS));
            }
            assertEquals(1, ids.stream().distinct().count(), "5 concurrent expense requests with same key must yield 1 row");
        } finally {
            pool.shutdownNow();
        }

        // 3. 5-way concurrent Wallet Top-Up idempotency -> exactly 1 DB record
        String tuKey = "p2-tu-idem-" + UUID.randomUUID();
        ExecutorService pool2 = Executors.newFixedThreadPool(5);
        try {
            List<Future<Long>> futures = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                futures.add(pool2.submit(() -> {
                    as("CUSTOMER");
                    try {
                        return service.createTopUp(wid("CUSTOMER"), amount("66.00", tuKey)).id();
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            List<Long> ids = new ArrayList<>();
            for (Future<Long> f : futures) {
                ids.add(f.get(20, TimeUnit.SECONDS));
            }
            assertEquals(1, ids.stream().distinct().count(), "5 concurrent top-up requests with same key must yield 1 row");
        } finally {
            pool2.shutdownNow();
        }

        invariant(wid("CUSTOMER"));
    }

    @Test
    void nightAuditOverdueStayDoesNotAutoChargeOrBlockAndEvictsBusinessDateCache() {
        mutableClock.day(0);
        syncBusinessDateToHotelDate();
        LocalDate d0 = businessDateService.current().getBusinessDate();
        fundWallet("CUSTOMER", "3000.00");

        // Create, approve, and check in a 1-night stay on d0 (planned checkout d0+1)
        RoomType rt = createTestRoomType("P2Audit", "300.00", 2);
        Long room1 = jdbc.queryForObject("SELECT id FROM room WHERE room_type_id=? ORDER BY id ASC LIMIT 1", Long.class, rt.getId());
        Long bOverdue = createPortalWalletBooking("CUSTOMER", rt.getId(), d0, d0.plusDays(1));
        as("OWNER");
        ApproveBookingRequest a1 = new ApproveBookingRequest();
        a1.setAssignedRoomId(room1);
        bookings.approveBooking(bOverdue, a1, uid("OWNER"));
        registerPrimaryGuest(bOverdue, "OWNER");
        bookings.checkIn(bOverdue, uid("OWNER"));

        Long folioId = jdbc.queryForObject("SELECT f.id FROM folio f JOIN stay s ON s.id=f.stay_id WHERE s.booking_id=?", Long.class, bOverdue);
        int itemsBefore = jdbc.queryForObject("SELECT COUNT(*) FROM folio_item WHERE folio_id=?", Integer.class, folioId);
        BigDecimal totalBefore = jdbc.queryForObject("SELECT total_amount FROM folio WHERE id=?", BigDecimal.class, folioId);

        // Warm businessDateCurrent Redis cache, then advance hotel clock to d0+1 so Night Audit can close d0 -> d0+1
        assertEquals(d0, businessDateService.current().getBusinessDate());
        mutableClock.day(1);

        String runKey1 = "p2-na-d0-" + UUID.randomUUID();
        NightAuditService.View run1 = nightAudit.execute(runKey1, uid("OWNER"));
        assertEquals("COMPLETED", run1.run().getStatus());
        assertEquals(d0.plusDays(1), businessDateService.current().getBusinessDate());

        // Idempotent replay with same requestKey on d0 returns the same COMPLETED run without double-advancing
        NightAuditService.View replay = nightAudit.execute(runKey1, uid("OWNER"));
        assertEquals(run1.run().getId(), replay.run().getId());
        assertEquals(d0.plusDays(1), businessDateService.current().getBusinessDate());

        // Advance hotel clock to d0+2: bOverdue (planned checkout d0+1) is now strictly overdue on d0+1!
        mutableClock.day(2);
        NightAuditService.Precheck precheck = nightAudit.precheck(uid("OWNER"));
        Long stayId = jdbc.queryForObject("SELECT id FROM stay WHERE booking_id=?", Long.class, bOverdue);
        assertTrue(precheck.overdueStayIds().contains(stayId), "Overdue stay should be surfaced for front-desk attention");

        NightAuditService.View run2 = nightAudit.execute("p2-na-d1-" + UUID.randomUUID(), uid("OWNER"));
        assertEquals("COMPLETED", run2.run().getStatus(), "Overdue stay alone must NOT block Night Audit");
        assertEquals(d0.plusDays(2), businessDateService.current().getBusinessDate());

        int itemsAfter = jdbc.queryForObject("SELECT COUNT(*) FROM folio_item WHERE folio_id=?", Integer.class, folioId);
        BigDecimal totalAfter = jdbc.queryForObject("SELECT total_amount FROM folio WHERE id=?", BigDecimal.class, folioId);
        int adjCount = jdbc.queryForObject("SELECT COUNT(*) FROM stay_adjustment WHERE stay_id=?", Integer.class, stayId);
        assertEquals(itemsBefore, itemsAfter, "Night Audit must NOT auto-post unconfirmed charges for overdue stay");
        assertEquals(0, totalBefore.compareTo(totalAfter), "Overdue stay folio total must remain unchanged");
        assertEquals(0, adjCount, "Night Audit must NOT auto-create unconfirmed stay extensions");
        mutableClock.day(0);
    }

    @Test
    void redisFailureResiliencePreservesAuthRbacAndDegradesCache() throws Exception {
        // Complete isolation: use mocked failing StringRedisTemplate (never touches shared Redis!)
        StringRedisTemplate failingRedis = mock(StringRedisTemplate.class);
        when(failingRedis.hasKey(anyString())).thenThrow(new RedisConnectionFailureException("Simulated Redis outage"));
        when(failingRedis.execute(any(), anyList(), any(), any())).thenThrow(new RedisConnectionFailureException("Simulated Redis outage"));

        // 1. AuthRateLimiter fails CLOSED on Redis outage (never silently allows brute-force!)
        AuthRateLimiter failingLimiter = new AuthRateLimiter(failingRedis, redisProperties);
        assertThrows(RedisConnectionFailureException.class, () -> failingLimiter.acquire("login", "127.0.0.1"));

        // 2. JwtAuthenticationFilter + JwtRevocationService during Redis outage (FAIL-CLOSED):
        //    - Tampered / invalid JWT is STILL rejected
        //    - Even a cryptographically valid JWT is rejected (fail-closed) while revocation status cannot be confirmed
        JwtUtil localJwt = new JwtUtil("0123456789abcdef0123456789abcdef0123456789abcdef", 3600_000L);
        JwtRevocationService failingRevocation = new JwtRevocationService(failingRedis, localJwt, redisProperties, Clock.systemUTC());
        SysUserMapper mockUsers = mock(SysUserMapper.class);
        SysRoleMapper mockRoles = mock(SysRoleMapper.class);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(localJwt, mockUsers, mockRoles, failingRevocation);

        HttpServletRequest badReq = mock(HttpServletRequest.class);
        HttpServletResponse badRes = mock(HttpServletResponse.class);
        FilterChain chain = mock(FilterChain.class);
        when(badReq.getHeader("Authorization")).thenReturn("Bearer invalid.jwt.token");
        SecurityContextHolder.clearContext();
        filter.doFilter(badReq, badRes, chain);
        assertNull(SecurityContextHolder.getContext().getAuthentication(), "Invalid JWT must remain rejected during Redis outage");

        String validToken = localJwt.generateToken(uid("STAFF"), "staff@test.invalid", "staff", List.of("STAFF"), AuthenticationSurface.PMS_INTERNAL);
        assertTrue(failingRevocation.isRevoked(validToken), "JwtRevocationService must fail-closed when Redis is unavailable");
        HttpServletRequest validReq = mock(HttpServletRequest.class);
        when(validReq.getHeader("Authorization")).thenReturn("Bearer " + validToken);
        SecurityContextHolder.clearContext();
        filter.doFilter(validReq, badRes, chain);
        assertNull(SecurityContextHolder.getContext().getAuthentication(), "Valid JWT must fail-closed when Redis revocation status cannot be confirmed");

        // 3. ResilientRedisCacheManager degrades gracefully when underlying RedisCacheWriter throws
        org.springframework.data.redis.cache.RedisCacheWriter failingWriter =
                mock(org.springframework.data.redis.cache.RedisCacheWriter.class);
        when(failingWriter.get(anyString(), any(byte[].class)))
                .thenThrow(new RedisConnectionFailureException("Simulated Redis outage"));
        org.springframework.data.redis.cache.RedisCacheConfiguration defaults =
                org.springframework.data.redis.cache.RedisCacheConfiguration.defaultCacheConfig();
        ResilientRedisCacheManager resilient = new ResilientRedisCacheManager(
                failingWriter, defaults, Map.of("cmsPublicNav", defaults));
        resilient.initializeCaches();
        Cache safeCache = resilient.getCache("cmsPublicNav");
        assertNotNull(safeCache);
        assertNull(safeCache.get("zh-CN"), "Cache read must fail-soft (return cache miss) instead of throwing 500");
    }

    @Test
    void paymentWebhookDuplicateDeliveryIsIdempotent() throws Exception {
        syncBusinessDateToHotelDate();
        LocalDate today = businessDateService.current().getBusinessDate();
        RoomType rt = createTestRoomType("P2Webhook", "210.00", 2);

        PaymentRequests.Checkout checkoutReq = new PaymentRequests.Checkout();
        checkoutReq.setRoomTypeId(rt.getId());
        checkoutReq.setCheckInDate(today.plusDays(7));
        checkoutReq.setCheckOutDate(today.plusDays(8));
        checkoutReq.setGuestCount(1);
        checkoutReq.setRequestKey("p2-wh-chk-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));

        var session = checkoutService.create(checkoutReq, uid("CUSTOMER"));
        PaymentRequests.Attempt attemptReq = new PaymentRequests.Attempt();
        attemptReq.setProvider("MOCK");
        attemptReq.setRequestKey("p2-wh-att-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        var attempt = attemptService.create(session.getId(), attemptReq, uid("CUSTOMER"));

        String secret = "phase2-isolated-mock-webhook-secret-012345";
        String eventId = "evt_p2_dup_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String providerPayId = "mock_pay_" + eventId;
        String canonical = String.join("|", eventId, "PAYMENT_SUCCEEDED", attempt.getMerchantPaymentNo(),
                providerPayId, "SUCCEEDED", attempt.getAmount().toPlainString(), "CNY");
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String sig = java.util.HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8)));

        String payload = String.format(
                "{\"providerEventId\":\"%s\",\"eventType\":\"PAYMENT_SUCCEEDED\",\"merchantPaymentNo\":\"%s\",\"providerPaymentId\":\"%s\",\"status\":\"SUCCEEDED\",\"amount\":%s,\"currency\":\"CNY\"}",
                eventId, attempt.getMerchantPaymentNo(), providerPayId, attempt.getAmount().toPlainString());

        // Invalid signature must be rejected with 401
        RawPaymentWebhook badSig = new RawPaymentWebhook(Map.of("X-Payment-Signature", List.of("bad-sig")), payload.getBytes(StandardCharsets.UTF_8));
        BusinessException sigEx = assertThrows(BusinessException.class, () -> webhookService.receive("MOCK", badSig));
        assertEquals(401, sigEx.getCode());

        RawPaymentWebhook raw = new RawPaymentWebhook(Map.of("X-Payment-Signature", List.of(sig)), payload.getBytes(StandardCharsets.UTF_8));

        // Deliver 5 concurrent duplicate webhooks for the same payment attempt
        ExecutorService pool = Executors.newFixedThreadPool(5);
        try {
            List<Future<Void>> futures = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                futures.add(pool.submit(() -> {
                    webhookService.receive("MOCK", raw);
                    return null;
                }));
            }
            for (Future<Void> f : futures) {
                f.get(20, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }

        // Verify strictly 1 Booking and 1 Deposit Payment created for this checkout session
        Integer bookingCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM booking WHERE id = (SELECT booking_id FROM payment_attempt WHERE id=?)",
                Integer.class, attempt.getId());
        assertEquals(1, bookingCount, "Duplicate webhooks must create strictly 1 booking");
        Long bookingId = jdbc.queryForObject("SELECT booking_id FROM payment_attempt WHERE id=?", Long.class, attempt.getId());
        Integer depPayCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_payment dp JOIN reservation_deposit_account a ON a.id=dp.account_id WHERE a.booking_id=?",
                Integer.class, bookingId);
        assertEquals(1, depPayCount, "Duplicate webhooks must post strictly 1 deposit payment");
    }
}
