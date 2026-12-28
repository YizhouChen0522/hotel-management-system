package com.johnny.hotel.support;

import com.johnny.hotel.dto.*;
import com.johnny.hotel.service.*;
import com.johnny.hotel.entity.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
        classes = com.johnny.hotel.HotelBackendApplication.class,
        properties = {
                "hotel.wallet.isolated.fixture=true",
                "hotel.time.reconciliation.enabled=false",
                "hotel.payment.recovery.enabled=false",
                "spring.flyway.clean-disabled=false",
                "logging.level.org.springframework=WARN",
                "logging.level.com.johnny=WARN",
                "logging.level.org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration=ERROR",
                "debug=false"
        }
)
@AutoConfigureMockMvc
@Import(IsolatedMysqlTest.Config.class)
@EnabledIfSystemProperty(named = "hotel.mysql.tests", matches = "true")
public abstract class IsolatedMysqlTest {
    private static final String REDIS_PREFIX = "hotel:mysql-test:" + UUID.randomUUID() + ":";
    private static final IsolatedWalletDatabaseReset DATABASE_RESET = new IsolatedWalletDatabaseReset();

    @DynamicPropertySource
    static void isolatedProps(DynamicPropertyRegistry r) {
        var e = WalletDevelopmentGuard.settings();
        r.add("spring.datasource.url", IsolatedWalletDatabase::url);
        r.add("spring.datasource.username", () -> e.get("DB_USERNAME"));
        r.add("spring.datasource.password", () -> e.get("DB_PASSWORD"));
    }

    @TestConfiguration
    public static class Config {
        @Bean @Primary MutableHotelClock testClock() { return new MutableHotelClock(); }
        @Bean SqlGate sqlGate() { return new SqlGate(); }
    }

    @Autowired protected JdbcTemplate jdbc;
    @Autowired protected org.flywaydb.core.Flyway flyway;
    @Autowired protected com.johnny.hotel.businessdate.BusinessDateService businessDates;
    @Autowired protected BookingService bookings;
    @Autowired protected RoomService rooms;
    @Autowired protected FolioService folios;
    @Autowired protected PaymentService payments;
    @Autowired protected FolioFinancialService financial;
    @Autowired protected FolioQueryService queries;
    @Autowired protected MutableHotelClock clock;
    @Autowired protected SqlGate gate;
    @Autowired protected PlatformTransactionManager txManager;
    @Autowired protected com.johnny.hotel.guest.GuestService guests;
    @Autowired protected com.johnny.hotel.wallet.WalletService walletService;
    protected final LocalDate arrival = LocalDate.of(2026, 10, 1);

    @BeforeEach
    void resetIsolatedDatabase() {
        if (!DATABASE_RESET.isCaptured()) {
            flyway.clean();
            flyway.migrate();
            businessDates.initializeOnce();
        }
        DATABASE_RESET.captureOrRestore(jdbc);
        assertTrue(jdbc.queryForObject("SELECT DATABASE()", String.class).matches("hotel_wallet_isolated_[0-9a-f]{12}"));
        gate.clear();
        clock.baseDate(arrival);
        jdbc.update("UPDATE hotel_business_date_control SET business_date=?, state='OPEN' WHERE id=1", arrival);
        jdbc.execute("SET FOREIGN_KEY_CHECKS = 0");
        try {
            jdbc.execute("TRUNCATE TABLE room");
            jdbc.execute("TRUNCATE TABLE room_type");
            jdbc.execute("TRUNCATE TABLE sys_user_role");
            jdbc.execute("TRUNCATE TABLE sys_user");
        } finally {
            jdbc.execute("SET FOREIGN_KEY_CHECKS = 1");
        }
        jdbc.update("INSERT INTO sys_user(id,username,password,status) VALUES(1,'test_customer','test-only',1),(2,'test_staff','test-only',1),(3,'test_other','test-only',1),(4,'test_staff_only','test-only',1)");
        jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT 1,id FROM sys_role WHERE role_code='CUSTOMER'");
        jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT 2,id FROM sys_role WHERE role_code='MANAGER'");
        jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT 4,id FROM sys_role WHERE role_code='STAFF'");
        jdbc.update("INSERT INTO room_type(id,type_name,base_price,capacity) VALUES(1,'test_standard',100,4),(2,'test_deluxe',150,4)");
        jdbc.update("INSERT INTO room(id,room_number,room_type_id,floor,status) VALUES(1,'T101',1,1,1),(2,'T102',1,1,1),(3,'T201',2,2,1),(4,'T202',2,2,1)");
        jdbc.update("INSERT INTO reservation_policy(version_no,name,status,created_by,activated_by,activated_time) VALUES(1,'Isolated test policy',1,2,2,NOW(6))");
        long policyId = jdbc.queryForObject("SELECT id FROM reservation_policy WHERE version_no=1", Long.class);
        jdbc.update("INSERT INTO reservation_policy_band(policy_id,min_lead_days,max_lead_days,refund_percent) VALUES(?,0,NULL,100.00)", policyId);
    }

    protected long create() {
        var prev = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        try {
            Long walletId = jdbc.queryForList("SELECT id FROM wallet WHERE user_id=1", Long.class).stream().findFirst().orElse(null);
            if (walletId == null) {
                jdbc.update("INSERT INTO wallet(user_id,balance,currency,status) VALUES(1,0.00,'CNY',1)");
                walletId = jdbc.queryForObject("SELECT id FROM wallet WHERE user_id=1", Long.class);
            }
            var customerAuth = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                    "test_customer", null, java.util.List.of(
                    new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_CUSTOMER"),
                    new org.springframework.security.core.authority.SimpleGrantedAuthority("SURFACE_CUSTOMER_PUBLIC")));
            customerAuth.setDetails(1L);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(customerAuth);
            var topUpReq = com.johnny.hotel.wallet.WalletRequests.TopUp.builder()
                    .amount(new BigDecimal("5000.00"))
                    .requestKey("isofund_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12))
                    .build();
            var topUp = walletService.createTopUp(walletId, topUpReq);
            var staffAuth = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                    "test_staff", null, java.util.List.of(
                    new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_MANAGER"),
                    new org.springframework.security.core.authority.SimpleGrantedAuthority("SURFACE_PMS_INTERNAL")));
            staffAuth.setDetails(2L);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(staffAuth);
            var confirmReq = com.johnny.hotel.wallet.WalletRequests.Decision.builder()
                    .requestKey("isook_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12))
                    .reason("Isolated test funding").build();
            walletService.confirm(topUp.walletId(), topUp.id(), confirmReq);
        } finally {
            if (prev == null) org.springframework.security.core.context.SecurityContextHolder.clearContext();
            else org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(prev);
        }
        var request = new CreateBookingRequest();
        request.setRoomTypeId(1L);
        request.setGuestCount(2);
        request.setCheckInDate(arrival);
        request.setCheckOutDate(arrival.plusDays(3));
        request.setRequestKey("iso_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        return bookings.createBooking(request, 1L).getId();
    }

    protected void approve(long id) {
        var r = new ApproveBookingRequest();
        r.setAssignedRoomId(1L);
        bookings.approveBooking(id, r, 2L);
        register(id);
    }

    protected void register(long id) {
        var p = com.johnny.hotel.guest.GuestRequests.Profile.builder()
                .firstName("Test").lastName("Guest").nationality("CA")
                .documentType("PASSPORT").documentNumber("DOC-" + id).build();
        var a = com.johnny.hotel.guest.GuestRequests.Add.builder()
                .role(com.johnny.hotel.guest.GuestRole.PRIMARY).profile(p).build();
        guests.addToBooking(id, a, 2L);
        guests.confirm(id, 2L);
    }

    protected long checkIn() {
        long id = create();
        approve(id);
        bookings.checkIn(id, 2L);
        return id;
    }

    protected long folio(long booking) {
        return jdbc.queryForObject("SELECT f.id FROM folio f JOIN stay s ON s.id=f.stay_id WHERE s.booking_id=?", Long.class, booking);
    }

    protected RecordPaymentRequest request(String amount) {
        return RecordPaymentRequest.builder()
                .amount(new BigDecimal(amount)).paymentMethod("CASH")
                .idempotencyKey(UUID.randomUUID().toString()).build();
    }

    protected Payment pay(long booking, String amount) {
        return payments.recordPayment(folio(booking), request(amount), 2L);
    }

    protected void change(long id, long room) {
        var r = new ChangeRoomDuringStayRequest();
        r.setNewRoomId(room);
        r.setReason("test move");
        bookings.changeRoomDuringStay(id, r, 2L);
    }

    protected FolioItemCommand fee(String key, String amount) {
        return FolioItemCommand.builder()
                .itemType("SERVICE_CHARGE").description("test service")
                .businessDate(arrival).quantity(BigDecimal.ONE)
                .unitPrice(new BigDecimal(amount)).amount(new BigDecimal(amount))
                .eventKey(key).build();
    }

    protected int state(long id) {
        return jdbc.queryForObject("SELECT status FROM booking WHERE id=?", Integer.class, id);
    }

    protected void invariants(long booking) {
        var tx = new TransactionTemplate(txManager);
        tx.setPropagationBehavior(3);
        tx.executeWithoutResult(status -> {
            var rows = jdbc.queryForList("SELECT f.* FROM folio f JOIN stay s ON s.id=f.stay_id WHERE s.booking_id=?", booking);
            if (rows.isEmpty()) {
                BigDecimal bookingTotal = jdbc.queryForObject("SELECT total_price FROM booking WHERE id=?", BigDecimal.class, booking);
                BigDecimal nightlySum = jdbc.queryForObject("SELECT COALESCE(SUM(rate_amount),0) FROM booking_nightly_rate WHERE booking_id=?", BigDecimal.class, booking);
                assertEquals(0, bookingTotal.compareTo(nightlySum));
                return;
            }
            var f = rows.get(0);
            long id = ((Number) f.get("id")).longValue();
            BigDecimal total = jdbc.queryForObject("SELECT COALESCE(SUM(amount),0) FROM folio_item WHERE folio_id=?", BigDecimal.class, id);
            BigDecimal paid = jdbc.queryForObject("SELECT COALESCE(SUM(amount),0) FROM payment WHERE folio_id=? AND status='SUCCESS'", BigDecimal.class, id);
            assertEquals(0, total.compareTo((BigDecimal) f.get("total_amount")));
            assertEquals(0, paid.compareTo((BigDecimal) f.get("paid_amount")));
            assertEquals(0, total.subtract(paid).compareTo((BigDecimal) f.get("balance_amount")));
        });
    }
}
