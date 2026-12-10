package com.johnny.hotel.wallet;

import com.johnny.hotel.cashier.CashierModels.Count;
import com.johnny.hotel.cashier.CashierModels.CreateDrawer;
import com.johnny.hotel.cashier.CashierService;
import com.johnny.hotel.payroll.PayrollCommands;
import com.johnny.hotel.payroll.PayrollService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PayrollCashSafetyTest extends WalletDevelopmentFixture {
    @Autowired PayrollService payroll;
    @Autowired CashierService cashier;

    @Test
    void approvedPayrollRequiresVerifiedCashAndPaysExactlyOnce() throws Exception {
        as("HR_ADMIN");
        var compensation = new PayrollCommands.CompensationCreate();
        compensation.setEmployeeId(uid("STAFF"));
        compensation.setPayType("MONTHLY");
        compensation.setCurrency("CNY");
        compensation.setBaseAmount(new BigDecimal("10.00"));
        compensation.setEffectiveFrom(LocalDate.of(2027, 1, 1));
        compensation.setReason("Isolated payroll safety test");
        payroll.compensation(compensation);

        var periodInput = new PayrollCommands.PeriodCreate();
        periodInput.setPeriodStart(LocalDateTime.of(2027, 1, 1, 0, 0));
        periodInput.setPeriodEnd(LocalDateTime.of(2027, 2, 1, 0, 0));
        periodInput.setCurrency("CNY");
        periodInput.setEmployeeIds(List.of(uid("STAFF")));
        periodInput.setRequestKey(UUID.randomUUID().toString());
        long periodId = payroll.createPeriod(periodInput).getId();
        assertEquals(1, payroll.calculate(periodId).getStatus());
        long slipId = payroll.payslips(periodId, 1, 20).getItems().get(0).getId();
        assertEquals(0, new BigDecimal("10.00").compareTo(payroll.detail(slipId).getNetPay()));
        assertEquals(1, payroll.periods(1, 1, 20).getTotal());
        assertEquals(0, payroll.periods(2, 1, 20).getTotal());
        assertEquals(3, payroll.history(periodId, 1, 20).getTotal());

        as("CUSTOMER");
        assertThrows(RuntimeException.class, () -> payroll.period(periodId));
        assertThrows(RuntimeException.class, () -> payroll.detail(slipId));

        as("OWNER");
        assertEquals(2, payroll.approve(periodId).getStatus());
        assertThrows(RuntimeException.class, () -> payroll.pay(slipId, payment("CASH", null)));
        as("STAFF");
        assertEquals(slipId, payroll.detail(slipId).getId());
        assertThrows(RuntimeException.class, () -> payroll.period(periodId));

        as("FINANCE");
        var bank = payment("BANK_TRANSFER", "unverified-reference");
        assertThrows(RuntimeException.class, () -> payroll.pay(slipId, bank));
        var cashPayment = payment("CASH", null);
        assertThrows(RuntimeException.class, () -> payroll.pay(slipId, cashPayment));
        assertEquals(0, count("payroll_payment", "payslip_id=?", slipId));
        assertEquals(0, count("hotel_expense", "reference_no=?", "PAYSLIP-" + slipId));

        as("FINANCE");
        var drawer = cashier.createDrawer(new CreateDrawer(run + "-payroll", "Payroll test drawer", "CNY"));
        as("HR_ADMIN");
        assertThrows(RuntimeException.class,
                () -> cashier.open(drawer.getId(), new Count(new BigDecimal("20.00"), null)));
        as("CUSTOMER");
        assertThrows(RuntimeException.class,
                () -> cashier.open(drawer.getId(), new Count(new BigDecimal("20.00"), null)));
        as("FINANCE");
        cashier.open(drawer.getId(), new Count(new BigDecimal("20.00"), null));
        var pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Object> attempt = () -> {
                as("FINANCE");
                try {
                    return payroll.pay(slipId, cashPayment);
                } catch (Throwable failure) {
                    return failure;
                }
            };
            var first = pool.submit(attempt);
            var second = pool.submit(attempt);
            assertTrue(!(first.get() instanceof Throwable));
            assertTrue(!(second.get() instanceof Throwable));
        } finally {
            pool.shutdownNow();
        }

        assertEquals(1, count("payroll_payment", "payslip_id=?", slipId));
        var payment = payroll.payment(slipId);
        assertNotNull(payment);
        assertEquals("CASH", payment.getPaymentMethod());
        assertEquals(1, count("cash_drawer_movement", "source_type='EXPENSE' AND source_id=?", payment.getExpenseId()));
        assertEquals(1, count("hotel_transaction_record", "source_type='EXPENSE' AND source_id=?", payment.getExpenseId()));
        assertEquals(3, payroll.period(periodId).getStatus());
        assertThrows(RuntimeException.class, () -> payroll.pay(slipId, payment("CASH", null)));
        as("HR_ADMIN");
        assertThrows(RuntimeException.class, () -> payroll.pay(slipId, cashPayment));
    }

    private PayrollCommands.PaymentConfirm payment(String method, String reference) {
        var command = new PayrollCommands.PaymentConfirm();
        command.setMethod(method);
        command.setExternalReference(reference);
        command.setRequestKey(UUID.randomUUID().toString());
        return command;
    }

    private int count(String table, String condition, Object value) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + condition,
            Integer.class, value);
    }
}
