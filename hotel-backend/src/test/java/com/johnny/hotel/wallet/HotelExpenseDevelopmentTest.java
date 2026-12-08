package com.johnny.hotel.wallet;

import com.johnny.hotel.cashier.CashierModels.Count;
import com.johnny.hotel.cashier.CashierModels.CreateDrawer;
import com.johnny.hotel.cashier.CashierService;
import com.johnny.hotel.financeexpense.ExpenseCategory;
import com.johnny.hotel.financeexpense.ExpenseCommands;
import com.johnny.hotel.financeexpense.ExpenseReversalCommands;
import com.johnny.hotel.financeexpense.HotelExpenseService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HotelExpenseDevelopmentTest extends WalletDevelopmentFixture {
    @Autowired private HotelExpenseService expenses;
    @Autowired private CashierService cashier;

    @Test
    void concurrentCashPayCreatesOneMovementAndImmutableExpense() {
        long id = approvedExpense("73.25", ExpenseCategory.SUPPLIES);
        openCashShift("SUPER_ADMIN", "100.00");
        var request = new ExpenseCommands.Pay(UUID.randomUUID().toString(), "CASH", null);
        concurrentSameResult(() -> expenses.pay(id, request, uid("SUPER_ADMIN")).getId());
        assertEquals(1, count("hotel_transaction_record",
                "source_type='EXPENSE' AND source_id=? AND direction='EXTERNAL_OUT'", id));
        assertEquals(1, count("cash_drawer_movement",
                "source_type='EXPENSE' AND source_id=? AND direction='OUT'", id));
        assertThrows(DataAccessException.class,
                () -> jdbc.update("UPDATE hotel_expense SET amount=99 WHERE id=?", id));
    }

    @Test
    void rejectedExpenseNeverPostsCashOrTransaction() {
        var created = expenses.create(create("11.00", ExpenseCategory.OTHER), uid("OWNER"));
        expenses.submit(created.getId(), action(null), uid("OWNER"));
        expenses.reject(created.getId(), action("Not authorized"), uid("SUPER_ADMIN"));
        assertEquals(0, count("hotel_transaction_record",
                "source_type='EXPENSE' AND source_id=?", created.getId()));
        assertEquals(0, count("cash_drawer_movement",
                "source_type='EXPENSE' AND source_id=?", created.getId()));
    }

    @Test
    void reversalRetainsSeparateAppendOnlyFacts() {
        long id = approvedExpense("120.00", ExpenseCategory.VENDOR);
        openCashShift("SUPER_ADMIN", "150.00");
        expenses.pay(id, new ExpenseCommands.Pay(UUID.randomUUID().toString(), "CASH", null),
                uid("SUPER_ADMIN"));
        openCashShift("OWNER", "0.00");
        var reversal = expenses.requestReversal(id, new ExpenseReversalCommands.Request(
                new BigDecimal("120.00"), "Isolated supplier return", UUID.randomUUID().toString()),
                uid("SUPER_ADMIN"));
        assertThrows(RuntimeException.class, () -> expenses.approveReversal(reversal.getId(),
                new ExpenseReversalCommands.Approve(UUID.randomUUID().toString(), true, null),
                uid("SUPER_ADMIN")));
        var approved = new ExpenseReversalCommands.Approve(
                UUID.randomUUID().toString(), true, null);
        concurrentSameResult(() -> expenses.approveReversal(
                reversal.getId(), approved, uid("OWNER")).getId());
        assertTrue(expenses.detail(id, uid("OWNER")).isFullyReversed());
        assertEquals(1, count("hotel_transaction_record",
                "source_type='EXPENSE_REVERSAL' AND business_reference_id=?", id));
        assertEquals(1, count("cash_drawer_movement",
                "source_type='EXPENSE_REVERSAL' AND source_id=?", reversal.getId()));
    }

    private long approvedExpense(String amount, ExpenseCategory category) {
        var created = expenses.create(create(amount, category), uid("OWNER"));
        assertThrows(RuntimeException.class,
                () -> expenses.approve(created.getId(), action(null), uid("OWNER")));
        expenses.submit(created.getId(), action(null), uid("OWNER"));
        expenses.approve(created.getId(), action(null), uid("SUPER_ADMIN"));
        return created.getId();
    }

    private ExpenseCommands.Create create(String amount, ExpenseCategory category) {
        return new ExpenseCommands.Create(new BigDecimal(amount), "CNY", category,
                "Isolated expense test", null, LocalDate.now(hotelClock),
                null, null, null, null, UUID.randomUUID().toString());
    }

    private ExpenseCommands.Action action(String reason) {
        return new ExpenseCommands.Action(UUID.randomUUID().toString(), reason);
    }

    private void openCashShift(String role, String opening) {
        as(role);
        var drawer = cashier.createDrawer(new CreateDrawer(
                run + "-expense-" + role, "Isolated expense drawer", "CNY"));
        cashier.open(drawer.getId(), new Count(new BigDecimal(opening), null));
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
            throw new AssertionError("Concurrent Expense operation failed", failure);
        } finally {
            pool.shutdownNow();
        }
    }
}
