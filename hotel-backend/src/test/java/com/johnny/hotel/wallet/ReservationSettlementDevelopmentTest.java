package com.johnny.hotel.wallet;

import com.johnny.hotel.HotelBackendApplication;
import com.johnny.hotel.booking.deposit.*;
import com.johnny.hotel.dto.*;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestRequests;
import com.johnny.hotel.guest.GuestService;
import com.johnny.hotel.reservation.*;
import com.johnny.hotel.payment.*;
import com.johnny.hotel.service.*;
import com.johnny.hotel.support.MutableHotelClock;
import com.johnny.hotel.support.WalletDevelopmentGuard;
import com.johnny.hotel.support.IsolatedWalletDatabase;
import com.johnny.hotel.wallet.RefundRequests;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.*;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes=HotelBackendApplication.class,properties={
        "hotel.wallet.isolated.fixture=true", "hotel.time.reconciliation.enabled=false",
        "hotel.time.zone-id=Asia/Shanghai",
        "hotel.payment.recovery.enabled=false",
        "hotel.payments.mock.webhook-secret=isolated-refund-test-secret-123456789",
        "logging.level.org.springframework=WARN"})
@Import(ReservationSettlementDevelopmentTest.TimeConfig.class)
@AutoConfigureMockMvc
@org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="hotel.wallet.dev.tests",matches="true")
class ReservationSettlementDevelopmentTest {
    @TestConfiguration static class TimeConfig {@Bean @Primary MutableHotelClock reservationClock(){return new MutableHotelClock();}}
    @DynamicPropertySource static void development(DynamicPropertyRegistry r){var e=WalletDevelopmentGuard.settings();
        r.add("spring.datasource.url",IsolatedWalletDatabase::url);r.add("spring.datasource.username",()->e.get("DB_USERNAME"));
        r.add("spring.datasource.password",()->e.get("DB_PASSWORD"));r.add("spring.data.redis.host",()->"localhost");
        r.add("spring.data.redis.port", () -> Integer.parseInt(
                System.getenv().getOrDefault("HOTEL_TEST_REDIS_PORT", "6379")));
        r.add("spring.data.redis.password", () -> e.get("REDIS_PASSWORD"));
        r.add("hotel.redis.prefix",()->"hotel:v38-test:");}
    @Autowired JdbcTemplate jdbc;
    @Autowired SysUserService users;
    @Autowired BookingService bookings;
    @Autowired DepositService deposits;
    @Autowired ReservationPolicyService policies;
    @Autowired StaffDirectService direct;
    @Autowired GuestService guests;
    @Autowired ReservationLifecycleService lifecycle;
    @Autowired WalletService walletService;
    @Autowired WalletMapper walletMapper;
    @Autowired com.johnny.hotel.cashier.CashierService cashier;
    @Autowired ReservationCheckoutService checkouts;
    @Autowired PaymentAttemptService attempts;
    @Autowired PaymentWebhookService paymentWebhooks;
    @Autowired DepositProviderRefundService providerRefunds;
    @Autowired com.johnny.hotel.finance.FinanceWorkbenchService finance;
    @Autowired MutableHotelClock clock;
    @Autowired MockMvc mvc;
    final String run="v38_"+UUID.randomUUID().toString().replace("-","").substring(0,16);
    final Map<String,Long> actors=new HashMap<>();
    long room,type;
    @BeforeEach void setup(){clock.day(0);jdbc.update("UPDATE hotel_business_date_control SET business_date=?, state='OPEN' WHERE id=1", LocalDate.now(clock));for(String role:List.of("CUSTOMER","OTHER_CUSTOMER","STAFF","MANAGER","OWNER")){
        String n=run+role.toLowerCase(Locale.ROOT);long id;
        if(role.contains("CUSTOMER")){var r=new RegisterCustomerRequest();r.setUsername(n);r.setEmail(n+"@example.test");r.setPassword("v38-test-only");r.setRealName("Reservation test");id=users.registerCustomer(r).getId();}
        else{var r=new RegisterEmployeeRequest();r.setUsername(n);r.setEmail(n+"@example.test");r.setPassword("v38-test-only");r.setRealName("Reservation test");r.setApplyRoleCode(role);id=users.registerEmployee(r).getId();jdbc.update("UPDATE sys_user SET status=1 WHERE id=?",id);jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT ?,id FROM sys_role WHERE role_code=?",id,role);}
        actors.put(role,id);
    }
        jdbc.update("INSERT INTO room_type(type_name,base_price,capacity) VALUES(?,100,4)",run);
        type=jdbc.queryForObject("SELECT id FROM room_type WHERE type_name=?",Long.class,run);
        jdbc.update("INSERT INTO room(room_number,room_type_id,floor,status) VALUES(?,?,1,1)",run,type);
        room=jdbc.queryForObject("SELECT id FROM room WHERE room_number=?",Long.class,run);
        as("OWNER");
        var drawer = cashier.createDrawer(new com.johnny.hotel.cashier.CashierModels.CreateDrawer(
                run + "staff-cash", "Isolated reservation cash", "CNY"));
        as("STAFF");
        cashier.open(drawer.getId(), new com.johnny.hotel.cashier.CashierModels.Count(
                BigDecimal.ZERO, null));
    }
    @AfterEach void clearAuth(){SecurityContextHolder.clearContext();}
    long id(String role){return actors.get(role);}
    void as(String role){var token=new UsernamePasswordAuthenticationToken("test",null,List.of(new SimpleGrantedAuthority("ROLE_"+(role.equals("OTHER_CUSTOMER")?"CUSTOMER":role))));token.setDetails(id(role));SecurityContextHolder.getContext().setAuthentication(token);}
    void policy(String near,String far){as("OWNER");var save=ReservationPolicyRequests.Save.builder().name(run).bands(List.of(
            ReservationPolicyRequests.Band.builder().minLeadDays(0).maxLeadDays(4).refundPercent(new BigDecimal(near)).build(),
            ReservationPolicyRequests.Band.builder().minLeadDays(5).refundPercent(new BigDecimal(far)).build())).build();
        policies.activate(policies.create(save).policy().getId());}
    void fundPortal(){as("CUSTOMER");long wallet=walletMapper.byUser(id("CUSTOMER")).getId();var top=walletService.createTopUp(wallet,WalletRequests.TopUp.builder().amount(new BigDecimal("1000.00")).requestKey(run+"fund"+UUID.randomUUID().toString().replace("-","").substring(0,8)).build());as("STAFF");walletService.confirm(wallet,top.id(),WalletRequests.Decision.builder().requestKey(run+"fundok"+UUID.randomUUID().toString().replace("-","").substring(0,8)).reason("Portal test funding").build());}
    long portal(int arrivalDay) {
        fundPortal();
        var request = new CreateBookingRequest();
        request.setRequestKey(run + "portal" + UUID.randomUUID().toString().replace("-", "").substring(0, 8));
        request.setRoomTypeId(type);
        request.setGuestCount(1);
        request.setCheckInDate(LocalDate.now(clock).plusDays(arrivalDay));
        request.setCheckOutDate(request.getCheckInDate().plusDays(3));
        return bookings.createBooking(request, id("CUSTOMER")).getId();
    }
    StaffDirectRequests.Create request(String suffix,int arrivalDay){return StaffDirectRequests.Create.builder().requestKey(run+suffix)
            .bookerProfile(GuestRequests.Profile.builder().firstName("Detached").lastName("Booker").documentNumber(run+suffix).build())
            .roomTypeId(type).reservedRoomId(room).guestCount(1)
            .checkInDate(LocalDate.now(clock).plusDays(arrivalDay))
            .checkOutDate(LocalDate.now(clock).plusDays(arrivalDay+3))
            .paymentMethod("CASH").receiptReference(run+suffix+"-paid").build();}
    void receive(long booking,String amount){as("STAFF");deposits.receive(booking,DepositRequests.Receive.builder().amount(new BigDecimal(amount))
            .paymentMethod("CASH").referenceNo(run+"receipt").requestKey(run+"receipt").build());}

    @Test @Transactional void customerCancellationUsesBoundPolicyAndReservesOnlyRemainingCredit(){policy("0","80");long b=portal(10);
        as("CUSTOMER");deposits.requestRefund(b,RefundRequests.Create.builder().amount(new BigDecimal("50"))
                .requestKey(run+"oldrefund").reason("Earlier partial refund").build());
        var fact=lifecycle.cancel(b,id("CUSTOMER"),"CUSTOMER","Guest changed plans");
        assertEquals(0,new BigDecimal("190.00").compareTo(fact.getRefundObligation()));
        assertEquals(0,new BigDecimal("60.00").compareTo(fact.getForfeitedAmount()));
        assertEquals(4,jdbc.queryForObject("SELECT status FROM booking WHERE id=?",Integer.class,b));
        assertEquals(0,deposits.summary(b).available().signum());
        assertEquals(fact.getId(),lifecycle.cancel(b,id("CUSTOMER"),"CUSTOMER","Guest changed plans").getId());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM stay WHERE booking_id=?",Integer.class,b));
    }

    @Test @Transactional void customerCannotCancelAnotherReservation(){policy("0","100");long b=portal(6);as("OTHER_CUSTOMER");
        assertThrows(BusinessException.class,()->lifecycle.cancel(b,id("OTHER_CUSTOMER"),"CUSTOMER","Not mine"));}

    @Test @Transactional void fullPortalDepositIsPolicyBase(){policy("0","80");long b=portal(10);
        assertNotNull(jdbc.queryForObject("SELECT reservation_policy_id FROM booking WHERE id=?",Long.class,b));
        as("CUSTOMER");var fact=lifecycle.cancel(b,id("CUSTOMER"),"CUSTOMER","Changed travel plans");
        assertEquals(0,new BigDecimal("240.00").compareTo(fact.getRefundObligation()));
        assertEquals(0,new BigDecimal("60.00").compareTo(fact.getForfeitedAmount()));
        assertEquals(0,deposits.summary(b).available().signum());
    }

    @Test
    void walletRefundEligibilityReadsInReadOnlyTransaction() {
        policy("100", "100");
        long bookingId = portal(10);
        as("CUSTOMER");
        lifecycle.cancel(bookingId, id("CUSTOMER"), "CUSTOMER", "UAT cancellation");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, bookingId);

        var eligibility = finance.refundEligibility(settlementId);
        assertTrue(eligibility.eligible());
        assertEquals("WALLET", eligibility.action());
    }

    @Test
    void rejectingFundedWalletBookingCreatesOneRefundObligation() {
        policy("100", "100");
        long bookingId = portal(10);
        BigDecimal contract = jdbc.queryForObject(
                "SELECT total_price FROM booking WHERE id=?", BigDecimal.class, bookingId);

        as("STAFF");
        bookings.rejectBooking(bookingId, id("STAFF"));
        bookings.rejectBooking(bookingId, id("STAFF"));

        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, bookingId);
        assertEquals(5, jdbc.queryForObject(
                "SELECT status FROM booking WHERE id=?", Integer.class, bookingId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_settlement WHERE booking_id=?",
                Integer.class, bookingId));
        assertEquals("HOTEL", jdbc.queryForObject(
                "SELECT initiator FROM reservation_cancellation WHERE booking_id=?",
                String.class, bookingId));
        assertEquals(0, contract.compareTo(jdbc.queryForObject(
                "SELECT total_price FROM booking WHERE id=?", BigDecimal.class, bookingId)));
        assertEquals("WALLET", finance.refundEligibility(settlementId).action());

        as("OWNER");
        assertEquals(1, lifecycle.refundWalletSettlement(
                bookingId, settlementId, id("OWNER")).getStatus());
        lifecycle.refundWalletSettlement(bookingId, settlementId, id("OWNER"));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM wallet_transaction WHERE source_type='DEPOSIT_REFUND' "
                        + "AND source_id=(SELECT id FROM deposit_refund WHERE settlement_id=?)",
                Integer.class, settlementId));
    }

    @Test
    void historicalRejectedBookingCanCreateMissingObligationOnce() {
        policy("100", "100");
        long bookingId = portal(10);
        jdbc.update("UPDATE booking SET status=5 WHERE id=?", bookingId);

        as("STAFF");
        bookings.rejectBooking(bookingId, id("STAFF"));
        bookings.rejectBooking(bookingId, id("STAFF"));

        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM reservation_cancellation WHERE booking_id=?",
                Integer.class, bookingId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Integer.class, bookingId));
        assertEquals(0, deposits.summary(bookingId).available().signum());
    }

    @Test
    void rejectingUnfundedBookingDoesNotInventRefundObligation() {
        as("STAFF");
        long profileId = guests.create(GuestRequests.Profile.builder()
                .firstName("Unfunded")
                .lastName("Reservation")
                .build(), id("STAFF")).id();
        jdbc.update("INSERT INTO booking(user_id, booker_guest_profile_id, created_by_user_id, "
                        + "room_type_id, guest_count, "
                        + "check_in_date, check_out_date, status, total_price, reservation_source) "
                        + "VALUES(?, ?, ?, ?, 1, ?, ?, 0, 0.00, 'CUSTOMER_PORTAL')",
                id("CUSTOMER"), profileId, id("CUSTOMER"), type,
                LocalDate.now(clock).plusDays(10),
                LocalDate.now(clock).plusDays(11));
        long bookingId = jdbc.queryForObject("SELECT MAX(id) FROM booking", Long.class);

        as("STAFF");
        bookings.rejectBooking(bookingId, id("STAFF"));

        assertEquals(5, jdbc.queryForObject(
                "SELECT status FROM booking WHERE id=?", Integer.class, bookingId));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_settlement WHERE booking_id=?",
                Integer.class, bookingId));
        assertEquals(0, jdbc.queryForObject(
                "SELECT refund_obligation FROM reservation_cancellation WHERE booking_id=?",
                BigDecimal.class, bookingId).signum());
    }

    @Test
    void pendingRefundRollsBackRejection() {
        policy("100", "100");
        long bookingId = portal(10);
        as("CUSTOMER");
        deposits.requestRefund(bookingId, RefundRequests.Create.builder()
                .amount(new BigDecimal("10.00"))
                .requestKey(run + "pendingrefund")
                .reason("Pending customer refund").build());

        as("STAFF");
        assertThrows(BusinessException.class,
                () -> bookings.rejectBooking(bookingId, id("STAFF")));
        assertEquals(0, jdbc.queryForObject(
                "SELECT status FROM booking WHERE id=?", Integer.class, bookingId));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_settlement WHERE booking_id=?",
                Integer.class, bookingId));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM reservation_cancellation WHERE booking_id=?",
                Integer.class, bookingId));
    }

    @Test
    void concurrentRejectionCreatesOneRefundObligation() throws Exception {
        policy("100", "100");
        long bookingId = portal(10);
        var start = new java.util.concurrent.CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var first = pool.submit(() -> {
                as("STAFF");
                start.await();
                return bookings.rejectBooking(bookingId, id("STAFF"));
            });
            var second = pool.submit(() -> {
                as("MANAGER");
                start.await();
                return bookings.rejectBooking(bookingId, id("MANAGER"));
            });
            start.countDown();
            assertEquals(5, first.get(15, TimeUnit.SECONDS).getStatus());
            assertEquals(5, second.get(15, TimeUnit.SECONDS).getStatus());
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Integer.class, bookingId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM reservation_cancellation WHERE booking_id=?",
                Integer.class, bookingId));
    }

    @Test
    @Transactional
    void walletSettlementCreditsOriginalWalletOnce() {
        policy("100", "100");
        long bookingId = portal(10);
        long walletId = walletMapper.byUser(id("CUSTOMER")).getId();
        var before = walletMapper.find(walletId).getBalance();
        as("CUSTOMER");
        lifecycle.cancel(bookingId, id("CUSTOMER"), "CUSTOMER", "UAT cancellation");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, bookingId);
        assertEquals("WALLET", finance.refundEligibility(settlementId).action());
        as("MANAGER");
        var completed = lifecycle.refundWalletSettlement(bookingId, settlementId, id("MANAGER"));
        assertEquals(1, completed.getStatus());
        assertEquals(before.add(completed.getAmount()), walletMapper.find(walletId).getBalance());
        assertFalse(finance.refundEligibility(settlementId).eligible());
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_refund WHERE settlement_id=? AND status=1",
                Integer.class, settlementId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM wallet_transaction WHERE source_type='DEPOSIT_REFUND' "
                        + "AND source_id=(SELECT id FROM deposit_refund WHERE settlement_id=?)",
                Integer.class, settlementId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM hotel_transaction_record "
                        + "WHERE source_type='DEPOSIT_SETTLEMENT_WALLET' AND source_id=?",
                Integer.class, settlementId));
        lifecycle.refundWalletSettlement(bookingId, settlementId, id("MANAGER"));
        assertEquals(before.add(completed.getAmount()), walletMapper.find(walletId).getBalance());
        assertEquals(0, deposits.summary(bookingId).balance().signum());
    }

    @Test
    @Transactional
    void cancelledBookingRefundSurvivesCustomerDeactivation() {
        policy("100", "100");
        long bookingId = portal(10);
        long walletId = walletMapper.byUser(id("CUSTOMER")).getId();
        as("CUSTOMER");
        lifecycle.cancel(bookingId, id("CUSTOMER"), "CUSTOMER", "UAT cancellation");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, bookingId);
        var before = walletMapper.find(walletId).getBalance();
        jdbc.update("UPDATE sys_user SET status=0 WHERE id=?", id("CUSTOMER"));
        as("MANAGER");
        var settled = lifecycle.refundWalletSettlement(bookingId, settlementId, id("MANAGER"));
        assertEquals(1, settled.getStatus());
        assertEquals(before.add(settled.getAmount()), walletMapper.find(walletId).getBalance());
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM wallet_transaction WHERE source_type='DEPOSIT_REFUND' "
                        + "AND source_id=(SELECT id FROM deposit_refund WHERE settlement_id=?)",
                Integer.class, settlementId));
    }

    @Test
    void concurrentWalletSettlementCreditsOnlyOnce() throws Exception {
        policy("100", "100");
        long bookingId = portal(10);
        as("CUSTOMER");
        lifecycle.cancel(bookingId, id("CUSTOMER"), "CUSTOMER", "Concurrent UAT refund");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, bookingId);
        long walletId = walletMapper.byUser(id("CUSTOMER")).getId();
        var before = walletMapper.find(walletId).getBalance();
        var pool = Executors.newFixedThreadPool(2);
        try {
            var first = pool.submit(() -> lifecycle.refundWalletSettlement(
                    bookingId, settlementId, id("MANAGER")).getStatus());
            var second = pool.submit(() -> lifecycle.refundWalletSettlement(
                    bookingId, settlementId, id("MANAGER")).getStatus());
            assertEquals(1, first.get(20, TimeUnit.SECONDS));
            assertEquals(1, second.get(20, TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, jdbc.queryForObject(
                "SELECT status FROM deposit_settlement WHERE id=?", Integer.class, settlementId));
        var amount = jdbc.queryForObject(
                "SELECT amount FROM deposit_settlement WHERE id=?", BigDecimal.class, settlementId);
        assertEquals(before.add(amount), walletMapper.find(walletId).getBalance());
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM wallet_transaction WHERE source_type='DEPOSIT_REFUND' "
                        + "AND source_id=(SELECT id FROM deposit_refund WHERE settlement_id=?)",
                Integer.class, settlementId));
    }

    @Test @Transactional void hotelCancellationCreatesFullOfflineRefundObligation(){policy("0","0");as("STAFF");var created=direct.create(request("hotel01",6));
        var fact=lifecycle.cancel(created.bookingId(),id("STAFF"),"HOTEL","Hotel cannot provide the room");
        assertEquals(0,created.acceptedQuote().compareTo(fact.getRefundObligation()));assertEquals(0,fact.getForfeitedAmount().signum());
        long settlement=jdbc.queryForObject("SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",Long.class,created.bookingId());
        as("MANAGER");
        assertThrows(BusinessException.class,
                () -> lifecycle.confirmExternalRefund(created.bookingId(),settlement,id("MANAGER"),run+"unverified-refund"));
        assertThrows(BusinessException.class,
                () -> lifecycle.refundCashSettlement(created.bookingId(), settlement, id("MANAGER")));
        assertEquals(0,jdbc.queryForObject("SELECT status FROM deposit_settlement WHERE id=?",Integer.class,settlement));
        assertEquals(created.acceptedQuote(),deposits.summary(created.bookingId()).balance());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM stay WHERE booking_id=?",Integer.class,created.bookingId()));
    }

    @Test
    @Transactional
    void cashSettlementRequiresShiftAndPostsCashOutOnce() {
        policy("0", "0");
        as("STAFF");
        var booking = direct.create(request("cashrefund", 6));
        long receiptId = booking.depositPaymentId();
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM cash_drawer_movement "
                        + "WHERE source_type='DEPOSIT_PAYMENT' AND source_id=? AND direction='IN'",
                Integer.class, receiptId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM hotel_transaction_record "
                        + "WHERE source_type='DEPOSIT_PAYMENT' AND source_id=? AND direction='EXTERNAL_IN'",
                Integer.class, receiptId));
        lifecycle.cancel(booking.bookingId(), id("STAFF"), "HOTEL", "UAT hotel cancellation");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, booking.bookingId());
        assertEquals("CASH", finance.refundEligibility(settlementId).action());
        as("MANAGER");
        assertThrows(BusinessException.class,
                () -> lifecycle.refundCashSettlement(booking.bookingId(), settlementId, id("MANAGER")));
        as("OWNER");
        var drawer = cashier.createDrawer(new com.johnny.hotel.cashier.CashierModels.CreateDrawer(
                run + "cash", "UAT cash drawer", "CNY"));
        as("MANAGER");
        cashier.open(drawer.getId(), new com.johnny.hotel.cashier.CashierModels.Count(
                booking.acceptedQuote(), null));
        var paid = lifecycle.refundCashSettlement(booking.bookingId(), settlementId, id("MANAGER"));
        assertEquals(1, paid.getStatus());
        lifecycle.refundCashSettlement(booking.bookingId(), settlementId, id("MANAGER"));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM cash_drawer_movement "
                        + "WHERE source_type='DEPOSIT_SETTLEMENT_CASH' AND source_id=?",
                Integer.class, settlementId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM hotel_transaction_record "
                        + "WHERE source_type='DEPOSIT_SETTLEMENT_CASH' AND source_id=?",
                Integer.class, settlementId));
        assertEquals(0, deposits.summary(booking.bookingId()).balance().signum());
    }

    @Test
    void cashStaffDirectWithoutShiftRollsBackReservationAndReceipt() {
        policy("0", "100");
        as("MANAGER");
        var command = request("cashNoShift", 6);

        assertThrows(BusinessException.class, () -> direct.create(command));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM booking WHERE staff_direct_request_key=?",
                Integer.class, command.getRequestKey()));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM deposit_payment WHERE request_key=?",
                Integer.class, command.getRequestKey()));
    }

    @Test
    @Transactional
    void unverifiedManualCardReceiptCannotCompleteRefund() {
        policy("0", "0");
        as("STAFF");
        var request = request("manualCard", 6);
        request.setPaymentMethod("CARD");
        var booking = direct.create(request);
        lifecycle.cancel(booking.bookingId(), id("STAFF"),
                "HOTEL", "Card refund proof test");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, booking.bookingId());
        as("MANAGER");
        assertThrows(BusinessException.class, () -> lifecycle.refundWalletSettlement(
                booking.bookingId(), settlementId, id("MANAGER")));
        assertThrows(BusinessException.class, () -> lifecycle.refundCashSettlement(
                booking.bookingId(), settlementId, id("MANAGER")));
        assertThrows(BusinessException.class, () -> providerRefunds.startMock(
                booking.bookingId(), settlementId, id("MANAGER")));
        assertFalse(finance.refundEligibility(settlementId).eligible());
        assertEquals(0, jdbc.queryForObject(
                "SELECT status FROM deposit_settlement WHERE id=?",
                Integer.class, settlementId));
    }

    @Test
    void signedMockRefundCompletesOnlyAfterVerifiedProviderEvent() throws Exception {
        policy("100", "100");
        as("CUSTOMER");
        var checkoutRequest = new PaymentRequests.Checkout();
        checkoutRequest.setRoomTypeId(type);
        checkoutRequest.setGuestCount(1);
        checkoutRequest.setCheckInDate(LocalDate.now(clock).plusDays(10));
        checkoutRequest.setCheckOutDate(LocalDate.now(clock).plusDays(12));
        checkoutRequest.setRequestKey(run + "mockCheckout");
        var checkout = checkouts.create(checkoutRequest, id("CUSTOMER"));
        var attemptRequest = new PaymentRequests.Attempt();
        attemptRequest.setProvider("MOCK");
        attemptRequest.setRequestKey(run + "mockAttempt");
        var attempt = attempts.create(checkout.getId(), attemptRequest, id("CUSTOMER"));
        String originalProviderId = run + "originalProvider";
        String paymentEventId = run + "paymentEvent";
        String paymentCanonical = String.join("|", paymentEventId, "payment.updated",
                attempt.getMerchantPaymentNo(), originalProviderId, "SUCCEEDED",
                attempt.getAmount().toPlainString(), attempt.getCurrency());
        String paymentBody = "{\"providerEventId\":\"" + paymentEventId
                + "\",\"eventType\":\"payment.updated\",\"merchantPaymentNo\":\""
                + attempt.getMerchantPaymentNo() + "\",\"providerPaymentId\":\""
                + originalProviderId + "\",\"status\":\"SUCCEEDED\",\"amount\":"
                + attempt.getAmount().toPlainString() + ",\"currency\":\""
                + attempt.getCurrency() + "\"}";
        paymentWebhooks.receive("MOCK", new RawPaymentWebhook(
                Map.of("X-Payment-Signature", List.of(sign(paymentCanonical))),
                paymentBody.getBytes(StandardCharsets.UTF_8)));
        long bookingId = attempts.get(attempt.getId(), id("CUSTOMER")).getBookingId();
        lifecycle.cancel(bookingId, id("CUSTOMER"), "CUSTOMER", "Provider refund UAT");
        long settlementId = jdbc.queryForObject(
                "SELECT id FROM deposit_settlement WHERE booking_id=? AND kind='REFUND'",
                Long.class, bookingId);
        as("MANAGER");
        var operation = providerRefunds.startMock(bookingId, settlementId, id("MANAGER"));
        assertEquals("MOCK", finance.refundEligibility(settlementId).action());
        assertEquals("PENDING", operation.getStatus());
        assertEquals(0, jdbc.queryForObject(
                "SELECT status FROM deposit_settlement WHERE id=?", Integer.class, settlementId));
        String refundEventId = run + "refundEvent";
        String providerRefundId = run + "providerRefund";
        String refundCanonical = String.join("|", refundEventId,
                operation.getMerchantRefundNo(), providerRefundId,
                originalProviderId, "SUCCEEDED", operation.getAmount().toPlainString(),
                operation.getCurrency());
        String refundBody = "{\"providerEventId\":\"" + refundEventId
                + "\",\"merchantRefundNo\":\"" + operation.getMerchantRefundNo()
                + "\",\"providerRefundId\":\"" + providerRefundId
                + "\",\"originalProviderPaymentId\":\"" + originalProviderId
                + "\",\"status\":\"SUCCEEDED\",\"amount\":"
                + operation.getAmount().toPlainString() + ",\"currency\":\""
                + operation.getCurrency() + "\"}";
        var raw = new RawPaymentWebhook(
                Map.of("X-Refund-Signature", List.of(sign(refundCanonical))),
                refundBody.getBytes(StandardCharsets.UTF_8));
        assertThrows(BusinessException.class, () -> providerRefunds.receiveMock(
                new RawPaymentWebhook(Map.of("X-Refund-Signature", List.of("invalid")), raw.body())));
        var wrongAmount = operation.getAmount().add(BigDecimal.ONE);
        String wrongCanonical = String.join("|", refundEventId,
                operation.getMerchantRefundNo(), providerRefundId,
                originalProviderId, "SUCCEEDED", wrongAmount.toPlainString(),
                operation.getCurrency());
        String wrongBody = refundBody.replace(
                "\"amount\":" + operation.getAmount().toPlainString(),
                "\"amount\":" + wrongAmount.toPlainString());
        assertThrows(BusinessException.class, () -> providerRefunds.receiveMock(
                new RawPaymentWebhook(
                        Map.of("X-Refund-Signature", List.of(sign(wrongCanonical))),
                        wrongBody.getBytes(StandardCharsets.UTF_8))));
        String wrongCurrencyCanonical = String.join("|", refundEventId,
                operation.getMerchantRefundNo(), providerRefundId,
                originalProviderId, "SUCCEEDED", operation.getAmount().toPlainString(), "USD");
        String wrongCurrencyBody = refundBody.replace(
                "\"currency\":\"" + operation.getCurrency() + "\"",
                "\"currency\":\"USD\"");
        assertThrows(BusinessException.class, () -> providerRefunds.receiveMock(
                new RawPaymentWebhook(
                        Map.of("X-Refund-Signature", List.of(sign(wrongCurrencyCanonical))),
                        wrongCurrencyBody.getBytes(StandardCharsets.UTF_8))));
        String wrongPaymentId = originalProviderId + "-other";
        String wrongSourceCanonical = String.join("|", refundEventId,
                operation.getMerchantRefundNo(), providerRefundId,
                wrongPaymentId, "SUCCEEDED", operation.getAmount().toPlainString(),
                operation.getCurrency());
        String wrongSourceBody = refundBody.replace(originalProviderId, wrongPaymentId);
        assertThrows(BusinessException.class, () -> providerRefunds.receiveMock(
                new RawPaymentWebhook(
                        Map.of("X-Refund-Signature", List.of(sign(wrongSourceCanonical))),
                        wrongSourceBody.getBytes(StandardCharsets.UTF_8))));
        assertEquals(0, jdbc.queryForObject(
                "SELECT status FROM deposit_settlement WHERE id=?", Integer.class, settlementId));
        var pool = Executors.newFixedThreadPool(2);
        try {
            var first = pool.submit(() -> providerRefunds.receiveMock(raw).getStatus());
            var second = pool.submit(() -> providerRefunds.receiveMock(raw).getStatus());
            assertEquals("SUCCEEDED", first.get(20, TimeUnit.SECONDS));
            assertEquals("SUCCEEDED", second.get(20, TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }
        assertEquals("SUCCEEDED", providerRefunds.receiveMock(raw).getStatus());
        assertEquals(1, jdbc.queryForObject(
                "SELECT status FROM deposit_settlement WHERE id=?", Integer.class, settlementId));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM hotel_transaction_record "
                        + "WHERE source_type='DEPOSIT_SETTLEMENT_PROVIDER' AND source_id=?",
                Integer.class, settlementId));
        assertEquals(0, deposits.summary(bookingId).balance().signum());
    }

    private String sign(String canonical) throws Exception {
        var mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(
                "isolated-refund-test-secret-123456789".getBytes(StandardCharsets.UTF_8),
                "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void internalRefundActionsRejectCustomerAndHrAdmin() throws Exception {
        String[] paths = {
                "/api/reservations/1/deposit-settlements/1/refund-wallet",
                "/api/reservations/1/deposit-settlements/1/refund-cash",
                "/api/reservations/1/deposit-settlements/1/refund-provider",
                "/api/reservations/1/deposit-settlements/1/confirm-external-refund"
        };
        for (String path : paths) {
            var request = post(path).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"externalReference\":\"unverified\"}");
            var hr = new UsernamePasswordAuthenticationToken("hr", null, List.of(
                    new SimpleGrantedAuthority("ROLE_HR_ADMIN"),
                    new SimpleGrantedAuthority("SURFACE_PMS_INTERNAL")));
            hr.setDetails(id("STAFF"));
            mvc.perform(request.with(authentication(hr))).andExpect(status().isForbidden());
            var customer = new UsernamePasswordAuthenticationToken("customer", null, List.of(
                    new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                    new SimpleGrantedAuthority("SURFACE_CUSTOMER_PUBLIC")));
            customer.setDetails(id("CUSTOMER"));
            mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"externalReference\":\"unverified\"}")
                            .with(authentication(customer)))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void rejectionAndHistoricalRepairRejectCustomerAndHrAdmin() throws Exception {
        String path = "/api/admin/bookings/1/reject";
        var hr = new UsernamePasswordAuthenticationToken("hr", null, List.of(
                new SimpleGrantedAuthority("ROLE_HR_ADMIN"),
                new SimpleGrantedAuthority("SURFACE_PMS_INTERNAL")));
        hr.setDetails(id("STAFF"));
        mvc.perform(post(path).with(authentication(hr)))
                .andExpect(status().isForbidden());

        var customer = new UsernamePasswordAuthenticationToken("customer", null, List.of(
                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                new SimpleGrantedAuthority("SURFACE_CUSTOMER_PUBLIC")));
        customer.setDetails(id("CUSTOMER"));
        mvc.perform(post(path).with(authentication(customer)))
                .andExpect(status().isForbidden());
    }

    @Test @Transactional void noShowForfeitsOnlyRealDepositAfterArrival(){policy("0","100");as("STAFF");var created=direct.create(request("noshow01",0));
        assertThrows(BusinessException.class,()->lifecycle.noShow(created.bookingId(),id("STAFF"),"Did not arrive"));
        clock.day(1);var fact=lifecycle.noShow(created.bookingId(),id("STAFF"),"Did not arrive");
        assertEquals(created.acceptedQuote(),fact.getForfeitedAmount());assertEquals(fact.getId(),lifecycle.noShow(created.bookingId(),id("STAFF"),"Did not arrive").getId());
        assertEquals(6,jdbc.queryForObject("SELECT status FROM booking WHERE id=?",Integer.class,created.bookingId()));
        assertEquals(0,deposits.summary(created.bookingId()).balance().signum());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM stay WHERE booking_id=?",Integer.class,created.bookingId()));
    }

    @Test @Transactional void laterPolicyNeverRepricesExistingReservationCancellation(){
        policy("0","80");long original=portal(10);long oldPolicy=jdbc.queryForObject("SELECT reservation_policy_id FROM booking WHERE id=?",Long.class,original);
        policy("0","20");long later=portal(10);
        as("CUSTOMER");var fact=lifecycle.cancel(original,id("CUSTOMER"),"CUSTOMER","Changed travel plans");
        assertEquals(oldPolicy,fact.getPolicyId());
        assertEquals(0,new BigDecimal("240.00").compareTo(fact.getRefundObligation()));
        assertNotEquals(oldPolicy,jdbc.queryForObject("SELECT reservation_policy_id FROM booking WHERE id=?",Long.class,later));
    }

    @Test @Transactional void cancellingOneReservationPreservesAnotherFutureRoomCommitment(){
        policy("0","100");as("STAFF");var first=direct.create(request("roomA01",6));
        var laterRequest=request("roomB01",11);var second=direct.create(laterRequest);
        lifecycle.cancel(first.bookingId(),id("STAFF"),"HOTEL","Hotel changed this reservation");
        assertEquals(1,jdbc.queryForObject("SELECT status FROM booking WHERE id=?",Integer.class,second.bookingId()));
        assertEquals(2,jdbc.queryForObject("SELECT status FROM room WHERE id=?",Integer.class,room));
    }

    @Test @Transactional void arrivedReservationRejectsCancellationAndNoShow(){
        policy("0","100");as("STAFF");var request=request("arrived01",0);
        request.getBookerProfile().setDocumentType("PASSPORT");request.getBookerProfile().setNationality("CA");
        var created=direct.create(request);guests.confirm(created.bookingId(),id("STAFF"));
        bookings.checkIn(created.bookingId(),id("STAFF"));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM stay WHERE booking_id=?",Integer.class,created.bookingId()));
        assertThrows(BusinessException.class,()->lifecycle.cancel(created.bookingId(),id("STAFF"),"HOTEL","Too late"));
        clock.day(1);assertThrows(BusinessException.class,()->lifecycle.noShow(created.bookingId(),id("STAFF"),"Too late"));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM reservation_cancellation WHERE booking_id=?",Integer.class,created.bookingId()));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM reservation_no_show WHERE booking_id=?",Integer.class,created.bookingId()));
    }
}
