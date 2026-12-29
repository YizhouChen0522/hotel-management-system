package com.johnny.hotel;

import com.johnny.hotel.businessdate.BusinessDateControl;
import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.cms.CmsBuilderModels;
import com.johnny.hotel.cms.CmsBuilderService;
import com.johnny.hotel.cms.CmsService;
import com.johnny.hotel.config.CacheConfig;
import com.johnny.hotel.config.HotelRedisProperties;
import com.johnny.hotel.entity.Booking;
import com.johnny.hotel.entity.Folio;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.mapper.*;
import com.johnny.hotel.nightaudit.NightAuditStateService;
import com.johnny.hotel.payment.PaymentCoreMapper;
import com.johnny.hotel.payment.PaymentRequests;
import com.johnny.hotel.payment.ReservationCheckoutService;
import com.johnny.hotel.reservation.ReservationPolicyService;
import com.johnny.hotel.security.JwtAuthenticationFilter;
import com.johnny.hotel.security.JwtRevocationService;
import com.johnny.hotel.service.FolioFinancialService;
import com.johnny.hotel.service.PricingService;
import com.johnny.hotel.stay.RoomConflictMapper;
import com.johnny.hotel.util.JwtUtil;
import com.johnny.hotel.wallet.*;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.apache.ibatis.annotations.Select;
import org.junit.jupiter.api.Test;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RetestFixesAndRedisTest {

    @Test
    void roomConflictMapperHandlesNullExcludedBookingId() throws Exception {
        for (String name : List.of("overlapping", "arriving")) {
            var method = java.util.Arrays.stream(RoomConflictMapper.class.getDeclaredMethods())
                    .filter(m -> m.getName().equals(name)).findFirst().orElseThrow();
            Select sel = method.getAnnotation(Select.class);
            assertNotNull(sel);
            String sql = String.join(" ", sel.value());
            assertTrue(sql.contains("#{excluded} IS NULL OR b.id<>#{excluded}"),
                    name + " must safely handle NULL excluded booking ID: " + sql);
        }
    }

    @Test
    void refundConfirmRejectsSelfApprovalByStaffInitiator() {
        RefundMapper refunds = mock(RefundMapper.class);
        FolioMapper folios = mock(FolioMapper.class);
        BookingMapper bookings = mock(BookingMapper.class);
        WalletMapper wallets = mock(WalletMapper.class);
        WalletPostingService posting = mock(WalletPostingService.class);
        RefundAccess access = mock(RefundAccess.class);
        FolioFinancialService financial = mock(FolioFinancialService.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        BusinessDateService businessDates = mock(BusinessDateService.class);

        RefundService svc = new RefundService(
                refunds, folios, bookings, wallets, posting, access, financial, audits, businessDates);

        // Manager (userId=20) initiated the refund and attempts to approve it themselves
        when(access.actor()).thenReturn(20L);
        Folio folio = Folio.builder().id(55L).bookingId(10L).currency("CNY").status(2).build();
        Booking booking = Booking.builder().id(10L).userId(5L).reservationSource("CUSTOMER_PORTAL").build();
        Refund pending = Refund.builder().id(99L).folioId(55L).bookingId(10L).userId(5L).walletId(6L)
                .currency("CNY").amount(new BigDecimal("100.00")).status(0).destination("HOTEL_WALLET")
                .requestedBy(20L).requestKey("req-key-0001").reason("Early checkout").build();
        when(folios.selectByIdForUpdate(55L)).thenReturn(folio);
        when(bookings.selectById(10L)).thenReturn(booking);
        when(financial.recalculateSummary(55L)).thenReturn(folio);
        when(refunds.forFolio(55L)).thenReturn(List.of(pending));

        RefundRequests.Process proc = new RefundRequests.Process();
        proc.setRequestKey("proc-key-0001");
        proc.setReason("Self approve attempt");
        BusinessException ex = assertThrows(BusinessException.class, () -> svc.confirm(55L, 99L, proc));
        assertEquals("REFUND_SELF_APPROVAL_FORBIDDEN", ex.getErrorCode());
        verifyNoInteractions(posting);
    }

    @Test
    void reservationCheckoutUsesBusinessDateDuringMidnightWindow() {
        PaymentCoreMapper db = mock(PaymentCoreMapper.class);
        PricingService pricing = mock(PricingService.class);
        ReservationPolicyService policies = mock(ReservationPolicyService.class);
        RoomTypeMapper roomTypes = mock(RoomTypeMapper.class);
        BusinessDateService businessDates = mock(BusinessDateService.class);
        // Hotel clock is already D+1 (2026-12-28 00:30), but Business Date is still D (2026-12-27)
        Clock midnightClock = Clock.fixed(Instant.parse("2026-12-28T05:30:00Z"), ZoneId.of("America/New_York"));
        when(businessDates.current()).thenReturn(BusinessDateControl.builder()
                .businessDate(LocalDate.of(2026, 12, 27)).state("OPEN").build());

        ReservationCheckoutService svc = new ReservationCheckoutService(
                db, pricing, policies, roomTypes, businessDates, midnightClock);
        ReflectionTestUtils.setField(svc, "ttlMinutes", 15L);
        ReflectionTestUtils.setField(svc, "currency", "CNY");

        // Requesting arrival on D (2026-12-27) should pass date guard and reach ensureCheckoutLock
        when(db.ensureCheckoutLock(5L, "mid-key-01")).thenThrow(new RuntimeException("reached-lock"));
        PaymentRequests.Checkout req = new PaymentRequests.Checkout();
        req.setRoomTypeId(1L);
        req.setCheckInDate(LocalDate.of(2026, 12, 27));
        req.setCheckOutDate(LocalDate.of(2026, 12, 28));
        req.setGuestCount(1);
        req.setRequestKey("mid-key-01");

        RuntimeException ex = assertThrows(RuntimeException.class, () -> svc.create(req, 5L));
        assertEquals("reached-lock", ex.getMessage());
    }

    @Test
    void jwtRevocationBlacklistsTokenInRedisAndFilterRejectsIt() throws Exception {
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(ops);
        HotelRedisProperties props = new HotelRedisProperties();
        JwtUtil jwt = new JwtUtil("0123456789abcdef0123456789abcdef0123456789abcdef", 3600_000L);
        Clock clock = Clock.systemUTC();
        JwtRevocationService revocation = new JwtRevocationService(redis, jwt, props, clock);

        String token = jwt.generateToken(10L, "staff@example.com", "staff", List.of("STAFF"));
        revocation.revokeFromHeader("Bearer " + token);

        String expectedKey = revocation.key(token);
        verify(ops).set(eq(expectedKey), eq("1"), argThat((Duration d) -> d.toMillis() > 0 && d.toMillis() <= 3600_000L));

        when(redis.hasKey(expectedKey)).thenReturn(true);
        assertTrue(revocation.isRevoked(token));

        // Verify JwtAuthenticationFilter rejects blacklisted token without touching DB
        SysUserMapper users = mock(SysUserMapper.class);
        SysRoleMapper roles = mock(SysRoleMapper.class);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwt, users, roles, revocation);
        HttpServletRequest request = mock(HttpServletRequest.class);
        HttpServletResponse response = mock(HttpServletResponse.class);
        FilterChain chain = mock(FilterChain.class);
        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);

        SecurityContextHolder.clearContext();
        filter.doFilter(request, response, chain);
        assertNull(SecurityContextHolder.getContext().getAuthentication());
        verifyNoInteractions(users, roles);
        verify(chain).doFilter(request, response);
    }

    @Test
    void jwtRevocationFailsClosedDuringRedisOutageAndRecoversWhenRedisReturns() throws Exception {
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        HotelRedisProperties props = new HotelRedisProperties();
        JwtUtil jwt = new JwtUtil("0123456789abcdef0123456789abcdef0123456789abcdef", 3600_000L);
        JwtRevocationService revocation = new JwtRevocationService(redis, jwt, props, Clock.systemUTC());

        String validToken = jwt.generateToken(10L, "staff@example.com", "staff", List.of("STAFF"));
        String expectedKey = revocation.key(validToken);

        // 1. Redis UP, token not revoked -> allowed
        when(redis.hasKey(expectedKey)).thenReturn(false);
        assertFalse(revocation.isRevoked(validToken));

        // 2. Redis DOWN -> fail-closed: isRevoked returns true and JwtAuthenticationFilter rejects even valid JWT
        when(redis.hasKey(expectedKey))
                .thenThrow(new org.springframework.data.redis.RedisConnectionFailureException("Redis down"));
        assertTrue(revocation.isRevoked(validToken));

        SysUserMapper users = mock(SysUserMapper.class);
        SysRoleMapper roles = mock(SysRoleMapper.class);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(jwt, users, roles, revocation);
        HttpServletRequest request = mock(HttpServletRequest.class);
        HttpServletResponse response = mock(HttpServletResponse.class);
        FilterChain chain = mock(FilterChain.class);
        when(request.getHeader("Authorization")).thenReturn("Bearer " + validToken);

        SecurityContextHolder.clearContext();
        filter.doFilter(request, response, chain);
        assertNull(SecurityContextHolder.getContext().getAuthentication(),
                "Fail-closed policy must reject token when Redis blacklist status cannot be verified");
        verifyNoInteractions(users, roles);

        // 3. Redis RECOVERED -> valid token accepted again; revoked token stays rejected
        doReturn(false).when(redis).hasKey(expectedKey);
        assertFalse(revocation.isRevoked(validToken));

        String revokedToken = jwt.generateToken(11L, "other@example.com", "other", List.of("STAFF"));
        doReturn(true).when(redis).hasKey(revocation.key(revokedToken));
        assertTrue(revocation.isRevoked(revokedToken));
    }

    @Test
    void jwtLogoutFailsClosedWith503WhenRedisUnavailableSoUnrevokedTokenIsNotReportedLoggedOut() {
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(ops);
        doThrow(new org.springframework.data.redis.RedisConnectionFailureException("Redis down"))
                .when(ops).set(anyString(), eq("1"), any(Duration.class));

        HotelRedisProperties props = new HotelRedisProperties();
        JwtUtil jwt = new JwtUtil("0123456789abcdef0123456789abcdef0123456789abcdef", 3600_000L);
        JwtRevocationService revocation = new JwtRevocationService(redis, jwt, props, Clock.systemUTC());
        String token = jwt.generateToken(10L, "staff@example.com", "staff", List.of("STAFF"));

        // Logout during Redis outage must fail explicitly with 503 AUTH_LOGOUT_UNAVAILABLE instead of returning 200
        BusinessException ex = assertThrows(BusinessException.class,
                () -> revocation.revokeFromHeader("Bearer " + token));
        assertEquals(503, ex.getCode());
        assertEquals("AUTH_LOGOUT_UNAVAILABLE", ex.getErrorCode());

        // Once Redis recovers, retrying logout stores the blacklist entry cleanly
        doNothing().when(ops).set(anyString(), eq("1"), any(Duration.class));
        assertDoesNotThrow(() -> revocation.revokeFromHeader("Bearer " + token));
        verify(ops, times(2)).set(eq(revocation.key(token)), eq("1"), any(Duration.class));
    }

    @Test
    void groupMapperNormalCommitmentsExcludeCheckedOutStaysAndCapacityGuardUsesCodedError() throws Exception {
        Select locked = com.johnny.hotel.group.GroupMapper.class
                .getMethod("lockedNormalCommitments", Long.class, LocalDate.class, LocalDate.class)
                .getAnnotation(Select.class);
        Select normal = com.johnny.hotel.group.GroupMapper.class
                .getMethod("normalCommitted", Long.class, LocalDate.class, LocalDate.class)
                .getAnnotation(Select.class);
        assertNotNull(locked);
        assertNotNull(normal);
        String lockedSql = String.join(" ", locked.value());
        String normalSql = String.join(" ", normal.value());
        assertTrue(lockedSql.contains("s.status<>1"), "lockedNormalCommitments must exclude checked-out stays: " + lockedSql);
        assertTrue(normalSql.contains("s.status<>1"), "normalCommitted must exclude checked-out stays: " + normalSql);
        assertTrue(lockedSql.contains("stay_adjustment"), "lockedNormalCommitments must honor stay_adjustment effective end date");

        RoomTypeMapper types = mock(RoomTypeMapper.class);
        com.johnny.hotel.mapper.RoomMapper rooms = mock(com.johnny.hotel.mapper.RoomMapper.class);
        com.johnny.hotel.group.GroupMapper groups = mock(com.johnny.hotel.group.GroupMapper.class);
        when(types.selectByIdForUpdate(7L)).thenReturn(com.johnny.hotel.entity.RoomType.builder().id(7L).build());
        when(rooms.sellableCount(7L)).thenReturn(2);
        when(groups.lockedNormalCommitments(eq(7L), any(), any())).thenReturn(List.of(1L, 2L));
        when(groups.lockedGroupCommitments(eq(7L), any(), any())).thenReturn(List.of());
        com.johnny.hotel.group.RoomTypeCapacityGuard guard = new com.johnny.hotel.group.RoomTypeCapacityGuard(types, rooms, groups);
        BusinessException ex = assertThrows(BusinessException.class,
                () -> guard.requireMarketCapacity(7L, LocalDate.of(2026, 12, 27), LocalDate.of(2026, 12, 28)));
        assertEquals("ROOM_TYPE_INVENTORY_EXHAUSTED", ex.getErrorCode());
    }

    @Test
    void redisCacheAnnotationsAndJsonSerializationAreWiredForCmsAndTimeContext() throws Exception {
        assertNotNull(BusinessDateService.class.getMethod("current").getAnnotation(Cacheable.class));
        assertNotNull(BusinessDateService.class.getMethod("initializeOnce").getAnnotation(CacheEvict.class));
        assertNotNull(NightAuditStateService.class.getMethod("begin", String.class, Long.class).getAnnotation(CacheEvict.class));
        assertNotNull(NightAuditStateService.class.getMethod("finish", Long.class, String.class, Long.class).getAnnotation(CacheEvict.class));
        assertNotNull(CmsBuilderService.class.getMethod("publicList", String.class).getAnnotation(Cacheable.class));
        assertNotNull(CmsBuilderService.class.getMethod("publicPage", String.class, String.class).getAnnotation(Cacheable.class));
        assertNotNull(CmsService.class.getMethod("publicNav", String.class).getAnnotation(Cacheable.class));

        // Verify Jackson 3 round-trips cached record & POJO cleanly
        var mapper = JsonMapper.shared();
        var bd = BusinessDateControl.builder().id(1).businessDate(LocalDate.of(2026, 12, 27)).state("OPEN").build();
        assertEquals(bd, mapper.readValue(mapper.writeValueAsBytes(bd), BusinessDateControl.class));
        var summary = new CmsBuilderModels.PublicSummary("test-slug", "中文", "English", "zh-CN", "SPRING", LocalDateTime.of(2026, 12, 27, 12, 0));
        assertEquals(summary, mapper.readValue(mapper.writeValueAsBytes(summary), CmsBuilderModels.PublicSummary.class));
    }
}
