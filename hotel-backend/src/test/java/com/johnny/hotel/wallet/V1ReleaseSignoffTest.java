package com.johnny.hotel.wallet;

import com.johnny.hotel.ar.ArModels;
import com.johnny.hotel.ar.ArService;
import com.johnny.hotel.cashier.CashierModels;
import com.johnny.hotel.cashier.CashierService;
import com.johnny.hotel.dto.CreateBookingRequest;
import com.johnny.hotel.dto.RegisterExpenseRequest;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.support.WalletDevelopmentGuard;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.DriverManager;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

class V1ReleaseSignoffTest extends FinancialDevelopmentFixture {

    @Autowired ArService arService;
    @Autowired CashierService cashierService;

    @Test
    void arCashPaymentConcurrencyDuplicateAndOverpaymentProtection() throws Exception {
        // 1. Seed a checked-in stay with an extra confirmed 100.00 charge -> folio balance = 100.00
        long bookingId = stay("CUSTOMER");
        long folioId = jdbc.queryForObject("SELECT id FROM folio WHERE stay_id=?", Long.class, sid(bookingId));
        as("MANAGER");
        var exp = expenses.register(folioId, RegisterExpenseRequest.builder()
                .idempotencyKey(UUID.randomUUID().toString())
                .itemType("SERVICE_CHARGE")
                .amount(new BigDecimal("100.00"))
                .businessDate(arrival)
                .description("V1 signoff corporate charge")
                .reason("Corporate banquet charge")
                .build());
        expenses.confirm(folioId, exp.id());

        // 2. Create COMPANY AR account & transfer 100.00 from folio -> AR outstanding = 100.00
        as("FINANCE");
        var arView = arService.create(ArModels.AccountRequest.builder()
                .accountType("COMPANY")
                .name("V1 Signoff Corp")
                .currency("CNY")
                .creditLimit(new BigDecimal("1000.00"))
                .paymentTermsDays(30)
                .contactName("Finance Lead")
                .contactEmail("lead@corp.test")
                .build());
        long arId = arView.getAccount().getId();
        arService.transfer(arId, folioId, ArModels.TransferRequest.builder()
                .amount(new BigDecimal("100.00"))
                .requestKey(run + "_ar_trf_1")
                .reason("Direct bill to corporate account")
                .build());
        assertEquals(0, new BigDecimal("100.00").compareTo(arService.get(arId).getOutstanding()));

        // 3. Create CNY drawer & open active cashier shift for FINANCE operator
        var drawer = cashierService.createDrawer(new CashierModels.CreateDrawer(
                "V1-AR-DRW-" + run.substring(0, 6), "V1 AR Drawer", "CNY"));
        cashierService.open(drawer.getId(), new CashierModels.Count(new BigDecimal("500.00"), "Opening float"));

        // 4A. Concurrent duplicate same-requestKey CASH payment (8 threads x 40.00) -> posts ONCE
        String sameKey = run + "_ar_cash_dup";
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            CountDownLatch startA = new CountDownLatch(1);
            List<Future<Object>> dupFutures = new ArrayList<>();
            for (int i = 0; i < 8; i++) {
                dupFutures.add(pool.submit(() -> {
                    SecurityContextHolder.getContext().setAuthentication(auth("FINANCE"));
                    try {
                        startA.await();
                        return arService.pay(arId, ArModels.PaymentRequest.builder()
                                .amount(new BigDecimal("40.00"))
                                .requestKey(sameKey)
                                .paymentMethod("CASH")
                                .build());
                    } catch (Throwable t) {
                        return t;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            startA.countDown();
            int dupSuccess = 0;
            for (var f : dupFutures) {
                Object res = f.get(15, TimeUnit.SECONDS);
                if (res instanceof Throwable t) {
                    // Only BusinessException / transient lock conflict allowed; never unexpected NPE/ISE
                    assertTrue(t instanceof BusinessException || t instanceof DataAccessException,
                            "Unexpected exception on concurrent duplicate AR CASH pay: " + t);
                } else {
                    dupSuccess++;
                }
            }
            assertTrue(dupSuccess >= 1, "At least one duplicate-key AR CASH payment must succeed");
            assertEquals(1, jdbc.queryForObject(
                    "SELECT COUNT(*) FROM ar_ledger_entry WHERE account_id=? AND request_key=?", Integer.class, arId, sameKey));
            assertEquals(0, new BigDecimal("60.00").compareTo(arService.get(arId).getOutstanding()));

            // Retry with same key after concurrency settles must return the exact same entry idempotently
            as("FINANCE");
            var idempRetry = arService.pay(arId, ArModels.PaymentRequest.builder()
                    .amount(new BigDecimal("40.00"))
                    .requestKey(sameKey)
                    .paymentMethod("CASH")
                    .build());
            assertNotNull(idempRetry.getId());
            assertEquals(0, new BigDecimal("60.00").compareTo(arService.get(arId).getOutstanding()));

            // 4B. Concurrent overpayment race (8 threads x distinct keys x 40.00 against 60.00 outstanding -> AT MOST 1 wins!)
            CountDownLatch startB = new CountDownLatch(1);
            List<Future<Object>> raceFutures = new ArrayList<>();
            for (int i = 0; i < 8; i++) {
                final String uniqKey = run + "_ar_cash_race_" + i;
                raceFutures.add(pool.submit(() -> {
                    SecurityContextHolder.getContext().setAuthentication(auth("FINANCE"));
                    try {
                        startB.await();
                        return arService.pay(arId, ArModels.PaymentRequest.builder()
                                .amount(new BigDecimal("40.00"))
                                .requestKey(uniqKey)
                                .paymentMethod("CASH")
                                .build());
                    } catch (Throwable t) {
                        return t;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                }));
            }
            startB.countDown();
            int raceWins = 0;
            for (var f : raceFutures) {
                Object res = f.get(15, TimeUnit.SECONDS);
                if (res instanceof Throwable t) {
                    assertTrue(t instanceof BusinessException || t instanceof DataAccessException,
                            "Unexpected exception on concurrent AR overpayment race: " + t);
                } else {
                    raceWins++;
                }
            }
            assertEquals(1, raceWins, "Exactly 1 of 8 concurrent 40.00 AR payments can succeed against 60.00 outstanding");
            as("FINANCE");
            assertEquals(0, new BigDecimal("20.00").compareTo(arService.get(arId).getOutstanding()));

            // 4C. Overpayment of 20.01 rejected; exact 20.00 settles to 0.00
            assertThrows(BusinessException.class, () -> arService.pay(arId, ArModels.PaymentRequest.builder()
                    .amount(new BigDecimal("20.01"))
                    .requestKey(run + "_ar_over_2001")
                    .paymentMethod("CASH")
                    .build()));
            arService.pay(arId, ArModels.PaymentRequest.builder()
                    .amount(new BigDecimal("20.00"))
                    .requestKey(run + "_ar_exact_2000")
                    .paymentMethod("CASH")
                    .build());
            assertEquals(0, BigDecimal.ZERO.compareTo(arService.get(arId).getOutstanding()));

            // Verify 3-way accounting conservation: AR ledger == Cashier movement == Hotel transaction record == 100.00
            BigDecimal arPaidSum = jdbc.queryForObject(
                    "SELECT COALESCE(SUM(amount),0) FROM ar_ledger_entry WHERE account_id=? AND entry_type='PAYMENT'",
                    BigDecimal.class, arId);
            BigDecimal cashMoveSum = jdbc.queryForObject(
                    "SELECT COALESCE(SUM(amount),0) FROM cash_drawer_movement WHERE drawer_id=? AND source_type='AR_PAYMENT'",
                    BigDecimal.class, drawer.getId());
            BigDecimal txSum = jdbc.queryForObject(
                    "SELECT COALESCE(SUM(amount),0) FROM hotel_transaction_record WHERE source_type='AR_PAYMENT' AND source_id IN (SELECT id FROM ar_ledger_entry WHERE account_id=?)",
                    BigDecimal.class, arId);
            assertEquals(0, new BigDecimal("100.00").compareTo(arPaidSum));
            assertEquals(0, new BigDecimal("100.00").compareTo(cashMoveSum));
            assertEquals(0, new BigDecimal("100.00").compareTo(txSum));
        } finally {
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(10, TimeUnit.SECONDS));
        }
    }

    @Test
    void dataConflictRetryWithSameRequestKeyPreservesAccountingConsistency() throws Exception {
        // Fund CUSTOMER with 2000.00 so up to 6 bookings of 100.00 (1 night) are legitimately affordable
        fundReservation("CUSTOMER");
        fundReservation("CUSTOMER");
        BigDecimal startBal = wallets.find(wid("CUSTOMER")).getBalance();
        String token = jwt.generateToken(uid("CUSTOMER"), "retry-cust@example.test", "retry-cust",
                List.of("CUSTOMER"));
        HttpClient client = HttpClient.newHttpClient();

        // Fire 6 concurrent legitimate 1-night bookings (100.00 each) for the same customer to provoke lock/conflict contention
        int count = 6;
        List<String> keys = new ArrayList<>();
        for (int i = 0; i < count; i++) keys.add(run + "_retry_bk_" + i);

        ExecutorService pool = Executors.newFixedThreadPool(count);
        List<Integer> firstStatuses = new ArrayList<>();
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Integer>> futures = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                final int idx = i;
                futures.add(pool.submit(() -> {
                    start.await();
                    String body = "{\"roomTypeId\":" + type1 + ",\"guestCount\":1,\"checkInDate\":\"" + arrival.plusDays(10 + idx)
                            + "\",\"checkOutDate\":\"" + arrival.plusDays(11 + idx) + "\",\"requestKey\":\"" + keys.get(idx) + "\"}";
                    var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/public/customer/bookings"))
                            .header("Authorization", "Bearer " + token)
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofString(body))
                            .build();
                    return client.send(req, HttpResponse.BodyHandlers.ofString()).statusCode();
                }));
            }
            start.countDown();
            for (var f : futures) {
                int st = f.get(15, TimeUnit.SECONDS);
                assertTrue(st == 200 || st == 409, "Expected 200 or 409 DATA_CONFLICT, got HTTP " + st);
                firstStatuses.add(st);
            }
        } finally {
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(10, TimeUnit.SECONDS));
        }

        // Retry ALL 6 keys sequentially (both the 409 losers AND the 200 winners!) -> every single one must return 200!
        for (int i = 0; i < count; i++) {
            String body = "{\"roomTypeId\":" + type1 + ",\"guestCount\":1,\"checkInDate\":\"" + arrival.plusDays(10 + i)
                    + "\",\"checkOutDate\":\"" + arrival.plusDays(11 + i) + "\",\"requestKey\":\"" + keys.get(i) + "\"}";
            var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/public/customer/bookings"))
                    .header("Authorization", "Bearer " + token)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            var res = client.send(req, HttpResponse.BodyHandlers.ofString());
            assertEquals(200, res.statusCode(), "Retry with same requestKey must succeed cleanly: " + res.body());
        }

        // Verify exact accounting conservation: exactly 6 bookings, wallet debited exactly 600.00, 0 ledger drift!
        int createdCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM booking WHERE user_id=? AND portal_request_key LIKE ?",
                Integer.class, uid("CUSTOMER"), run + "_retry_bk_%");
        assertEquals(count, createdCount);
        BigDecimal endBal = wallets.find(wid("CUSTOMER")).getBalance();
        assertEquals(0, startBal.subtract(new BigDecimal("600.00")).compareTo(endBal));
        invariant(wid("CUSTOMER"));
    }

    @Test
    void v70ToV71UpgradePathPreservesExistingRowsAndActivatesDeleteProtection() throws Exception {
        var settings = WalletDevelopmentGuard.settings();
        String user = settings.get("DB_USERNAME");
        String pass = settings.get("DB_PASSWORD");
        String schema = "hotel_v71_upgrade_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String adminUrl = "jdbc:mysql://localhost:3306/?useUnicode=true&characterEncoding=utf-8&serverTimezone=UTC";
        String schemaUrl = "jdbc:mysql://localhost:3306/" + schema + "?useUnicode=true&characterEncoding=utf-8&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true";

        try (var conn = DriverManager.getConnection(adminUrl, user, pass);
             var stmt = conn.createStatement()) {
            stmt.executeUpdate("CREATE DATABASE " + schema + " CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        }

        try {
            // 1. Migrate clean disposable schema up to V70
            Flyway v70 = Flyway.configure()
                    .dataSource(schemaUrl, user, pass)
                    .locations("classpath:db/migration")
                    .target("70")
                    .load();
            var r70 = v70.migrate();
            assertEquals("70", r70.targetSchemaVersion);

            // Seed a minimal existing user + operator + top-up ledger row on V70 before upgrading to V71
            try (var conn = DriverManager.getConnection(schemaUrl, user, pass);
                 var stmt = conn.createStatement()) {
                stmt.executeUpdate("INSERT INTO sys_user(username,password,real_name,email,status) VALUES('v70_u','x','V70 User','v70@test.local',1)");
                stmt.executeUpdate("INSERT INTO sys_user(username,password,real_name,email,status) VALUES('v70_op','x','V70 Op','v70op@test.local',1)");
                var rs = stmt.executeQuery("SELECT id FROM sys_user WHERE username='v70_u'");
                rs.next();
                long uid = rs.getLong(1);
                var oprs = stmt.executeQuery("SELECT id FROM sys_user WHERE username='v70_op'");
                oprs.next();
                long opid = oprs.getLong(1);
                stmt.executeUpdate("INSERT INTO wallet(user_id,balance,currency,status) VALUES(" + uid + ",0.00,'CNY',1)");
                var wrs = stmt.executeQuery("SELECT id FROM wallet WHERE user_id=" + uid);
                wrs.next();
                long wid = wrs.getLong(1);
                stmt.executeUpdate("INSERT INTO wallet_top_up(wallet_id,amount,request_key,status,requested_by) VALUES(" + wid + ",10.00,'v70_topup_req',0," + uid + ")");
                var trs = stmt.executeQuery("SELECT id FROM wallet_top_up WHERE request_key='v70_topup_req'");
                trs.next();
                long tid = trs.getLong(1);
                stmt.executeUpdate("INSERT INTO wallet_transaction(wallet_id,transaction_type,amount,balance_before,balance_after,source_type,source_id,request_key,operator_user_id) VALUES(" + wid + ",1,10.00,0.00,10.00,'TOP_UP_REQUEST'," + tid + ",'v70_seed_tx'," + opid + ")");
                stmt.executeUpdate("UPDATE wallet SET balance=10.00 WHERE id=" + wid);
                stmt.executeUpdate("UPDATE wallet_top_up SET status=1,resolved_by=" + opid + ",resolution_key='v70_seed_tx',reason='v70 approved',resolved_time=NOW() WHERE id=" + tid);
            }

            // 2. Upgrade V70 -> V71 cleanly in-place
            Flyway v71 = Flyway.configure()
                    .dataSource(schemaUrl, user, pass)
                    .locations("classpath:db/migration")
                    .target("71")
                    .load();
            var r71 = v71.migrate();
            assertEquals("71", r71.targetSchemaVersion);
            assertEquals(1, r71.migrationsExecuted);

            // 3. Verify existing V70 row preserved, all 7 V71 triggers exist, and DELETE is now blocked with 1644!
            try (var conn = DriverManager.getConnection(schemaUrl, user, pass);
                 var stmt = conn.createStatement()) {
                var cntRs = stmt.executeQuery("SELECT COUNT(*) FROM wallet_transaction WHERE request_key='v70_seed_tx'");
                cntRs.next();
                assertEquals(1, cntRs.getInt(1), "Pre-existing V70 wallet_transaction row must remain untouched");

                var trigRs = stmt.executeQuery(
                        "SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA='" + schema + "' " +
                        "AND TRIGGER_NAME IN ('folio_item_no_delete','payment_no_delete','wallet_transaction_no_delete','refund_no_delete','deposit_payment_no_delete','deposit_transfer_no_delete','deposit_refund_no_delete')");
                trigRs.next();
                assertEquals(7, trigRs.getInt(1), "All 7 V71 BEFORE DELETE triggers must be installed");

                var sqlEx = assertThrows(java.sql.SQLException.class,
                        () -> stmt.executeUpdate("DELETE FROM wallet_transaction WHERE request_key='v70_seed_tx'"));
                assertEquals(1644, sqlEx.getErrorCode());
            }
        } finally {
            try (var conn = DriverManager.getConnection(adminUrl, user, pass);
                 var stmt = conn.createStatement()) {
                stmt.executeUpdate("DROP DATABASE IF EXISTS " + schema);
            }
        }
    }
}
