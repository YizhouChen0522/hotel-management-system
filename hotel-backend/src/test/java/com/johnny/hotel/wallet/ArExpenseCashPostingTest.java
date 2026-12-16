package com.johnny.hotel.wallet;

import com.johnny.hotel.ar.ArModels.AccountRequest;
import com.johnny.hotel.ar.ArModels.PaymentRequest;
import com.johnny.hotel.ar.ArModels.TransferRequest;
import com.johnny.hotel.ar.ArService;
import com.johnny.hotel.cashier.CashierModels.Count;
import com.johnny.hotel.cashier.CashierModels.CreateDrawer;
import com.johnny.hotel.cashier.CashierService;
import com.johnny.hotel.financeexpense.ExpenseCategory;
import com.johnny.hotel.financeexpense.ExpenseCommands;
import com.johnny.hotel.financeexpense.HotelExpenseService;
import com.johnny.hotel.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ArExpenseCashPostingTest extends FinancialDevelopmentFixture {
    @Autowired private ArService ar;
    @Autowired private HotelExpenseService expenses;
    @Autowired private CashierService cashier;

    @Test
    void arCashCollectionAndExpensePayoutShareVerifiedDrawerFacts() {
        long bookingId = stay();
        long folioId = folio(bookingId);
        as("MANAGER");
        var charge = super.expenses.register(folioId, expense("25.00"));
        super.expenses.confirm(folioId, charge.id());
        BigDecimal due = jdbc.queryForObject(
                "SELECT balance_amount FROM folio WHERE id=?", BigDecimal.class, folioId);
        var transferAmount = due.min(new BigDecimal("25.00"));

        as("OWNER");
        var account = ar.create(AccountRequest.builder()
                .accountType("COMPANY").name(run + " AR")
                .currency("CNY").build()).getAccount();
        ar.transfer(account.getId(), folioId, TransferRequest.builder()
                .amount(transferAmount).requestKey(UUID.randomUUID().toString())
                .build());
        var drawer = cashier.createDrawer(new CreateDrawer(
                run + "-posting", "AR and Expense posting", "CNY"));
        var shift = cashier.open(drawer.getId(), new Count(BigDecimal.ZERO, null));

        var collection = new PaymentRequest();
        collection.setAmount(transferAmount);
        collection.setPaymentMethod("CASH");
        collection.setRequestKey(UUID.randomUUID().toString());
        long entryId = concurrentSameResult(() -> {
            as("OWNER");
            return ar.pay(account.getId(), collection).getId();
        });
        assertEquals(0, ar.get(account.getId()).getOutstanding().signum());
        assertEquals(1, count("cash_drawer_movement", "source_type='AR_PAYMENT' AND source_id=?", entryId));
        assertEquals(1, count("hotel_transaction_record", "source_type='AR_PAYMENT' AND source_id=?", entryId));
        var excessive = new PaymentRequest();
        excessive.setAmount(BigDecimal.ONE);
        excessive.setPaymentMethod("CASH");
        excessive.setRequestKey(UUID.randomUUID().toString());
        assertThrows(RuntimeException.class, () -> ar.pay(account.getId(), excessive));

        BigDecimal payoutAmount = transferAmount.min(new BigDecimal("10.00"));
        var created = expenses.create(new ExpenseCommands.Create(
                payoutAmount, "CNY", ExpenseCategory.SUPPLIES,
                "Isolated cash payout", null, LocalDate.now(hotelClock),
                null, null, null, null, UUID.randomUUID().toString()), uid("MANAGER"));
        expenses.submit(created.getId(), action(), uid("MANAGER"));
        expenses.approve(created.getId(), action(), uid("OWNER"));
        var payment = new ExpenseCommands.Pay(UUID.randomUUID().toString(), "CASH", null);
        concurrentSameResult(() -> expenses.pay(created.getId(), payment, uid("OWNER")).getId());
        assertEquals(3, expenses.detail(created.getId(), uid("OWNER")).getExpense().getStatus());
        assertEquals(1, count("cash_drawer_movement", "source_type='EXPENSE' AND source_id=?", created.getId()));
        assertEquals(1, count("hotel_transaction_record", "source_type='EXPENSE' AND source_id=?", created.getId()));
        assertEquals(0, cashier.get(shift.shift().getId()).expected()
                .compareTo(transferAmount.subtract(payoutAmount)));
    }

    @Test
    void unverifiedChannelsAndMissingShiftCannotPost() {
        as("OWNER");
        var account = ar.create(AccountRequest.builder()
                .accountType("COMPANY").name(run + " blocked")
                .currency("CNY").build()).getAccount();
        var unsupported = new PaymentRequest();
        unsupported.setAmount(BigDecimal.ONE);
        unsupported.setPaymentMethod("BANK_TRANSFER");
        unsupported.setExternalReference("unverified-reference");
        unsupported.setRequestKey(UUID.randomUUID().toString());
        assertThrows(RuntimeException.class, () -> ar.pay(account.getId(), unsupported));

        var created = expenses.create(new ExpenseCommands.Create(
                new BigDecimal("12.00"), "CNY", ExpenseCategory.SUPPLIES,
                "Missing shift", null, LocalDate.now(hotelClock),
                null, null, null, null, UUID.randomUUID().toString()), uid("MANAGER"));
        expenses.submit(created.getId(), action(), uid("MANAGER"));
        expenses.approve(created.getId(), action(), uid("OWNER"));
        assertThrows(RuntimeException.class, () -> expenses.pay(created.getId(),
                new ExpenseCommands.Pay(UUID.randomUUID().toString(), "CARD", "unverified"), uid("OWNER")));
        assertThrows(RuntimeException.class, () -> expenses.pay(created.getId(),
                new ExpenseCommands.Pay(UUID.randomUUID().toString(), "CASH", null), uid("OWNER")));
        var emptyDrawer = cashier.createDrawer(new CreateDrawer(
                run + "-empty", "Empty payout drawer", "CNY"));
        cashier.open(emptyDrawer.getId(), new Count(BigDecimal.ZERO, null));
        assertThrows(RuntimeException.class, () -> expenses.pay(created.getId(),
                new ExpenseCommands.Pay(UUID.randomUUID().toString(), "CASH", null), uid("OWNER")));
        assertEquals(2, expenses.detail(created.getId(), uid("OWNER")).getExpense().getStatus());
        assertEquals(0, count("hotel_transaction_record", "source_type='EXPENSE' AND source_id=?", created.getId()));
    }

    @Test
    void differentCashRequestsCannotCollectTheSameArBalanceTwice() throws Exception {
        long bookingId = stay();
        long folioId = folio(bookingId);
        as("MANAGER");
        var charge = super.expenses.register(folioId, expense("1.00"));
        super.expenses.confirm(folioId, charge.id());
        as("OWNER");
        var account = ar.create(AccountRequest.builder()
                .accountType("COMPANY")
                .name(run + " concurrent cash")
                .currency("CNY")
                .build()).getAccount();
        ar.transfer(account.getId(), folioId, TransferRequest.builder()
                .amount(BigDecimal.ONE)
                .requestKey(UUID.randomUUID().toString())
                .build());
        var drawer = cashier.createDrawer(new CreateDrawer(
                run + "-concurrent", "Concurrent AR cash", "CNY"));
        cashier.open(drawer.getId(), new Count(BigDecimal.ZERO, null));

        var start = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var first = pool.submit(() -> collectOnce(account.getId(), start));
            var second = pool.submit(() -> collectOnce(account.getId(), start));
            start.countDown();

            int successful = 0;
            int rejected = 0;
            for (var result : java.util.List.of(first, second)) {
                try {
                    result.get(30, TimeUnit.SECONDS);
                    successful++;
                } catch (ExecutionException failure) {
                    assertInstanceOf(BusinessException.class, failure.getCause());
                    rejected++;
                }
            }
            assertEquals(1, successful);
            assertEquals(1, rejected);
        } finally {
            pool.shutdownNow();
        }

        assertEquals(0, ar.get(account.getId()).getOutstanding().signum());
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM ar_ledger_entry WHERE account_id=? AND entry_type='PAYMENT'",
                Integer.class, account.getId()));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM cash_drawer_movement WHERE source_type='AR_PAYMENT' "
                        + "AND source_id IN (SELECT id FROM ar_ledger_entry WHERE account_id=?)",
                Integer.class, account.getId()));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM hotel_transaction_record WHERE source_type='AR_PAYMENT' "
                        + "AND source_id IN (SELECT id FROM ar_ledger_entry WHERE account_id=?)",
                Integer.class, account.getId()));
    }

    private Long collectOnce(long accountId, CountDownLatch start) throws Exception {
        as("OWNER");
        start.await(10, TimeUnit.SECONDS);
        var command = new PaymentRequest();
        command.setAmount(BigDecimal.ONE);
        command.setPaymentMethod("CASH");
        command.setRequestKey(UUID.randomUUID().toString());
        return ar.pay(accountId, command).getId();
    }

    private ExpenseCommands.Action action() {
        return new ExpenseCommands.Action(UUID.randomUUID().toString(), null);
    }

    private int count(String table, String condition, long id) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + condition,
                Integer.class, id);
    }

    private long concurrentSameResult(Callable<Long> operation) {
        var pool = Executors.newFixedThreadPool(2);
        try {
            var first = pool.submit(operation);
            var second = pool.submit(operation);
            long id = first.get(30, TimeUnit.SECONDS);
            assertEquals(id, second.get(30, TimeUnit.SECONDS));
            return id;
        } catch (Exception failure) {
            throw new AssertionError("Concurrent cash posting failed", failure);
        } finally {
            pool.shutdownNow();
        }
    }
}
