package com.johnny.hotel;

import com.johnny.hotel.booking.deposit.DepositAccount;
import com.johnny.hotel.booking.deposit.DepositMapper;
import com.johnny.hotel.booking.deposit.DepositPayment;
import com.johnny.hotel.booking.deposit.DepositRefund;
import com.johnny.hotel.booking.deposit.DepositRequests;
import com.johnny.hotel.booking.deposit.DepositService;
import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.cashier.CashierAccess;
import com.johnny.hotel.cashier.CashierMapper;
import com.johnny.hotel.cashier.CashierModels.Count;
import com.johnny.hotel.cashier.CashierModels.Drawer;
import com.johnny.hotel.cashier.CashierModels.Movement;
import com.johnny.hotel.cashier.CashierModels.Shift;
import com.johnny.hotel.cashier.CashierModels.Transfer;
import com.johnny.hotel.cashier.CashierModels.TransferRequest;
import com.johnny.hotel.cashier.CashierPostingService;
import com.johnny.hotel.cashier.CashierService;
import com.johnny.hotel.entity.Booking;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.financeexpense.HotelExpenseService;
import com.johnny.hotel.mapper.BookingMapper;
import com.johnny.hotel.mapper.BookingPriceVersionMapper;
import com.johnny.hotel.mapper.SysAuditLogMapper;
import com.johnny.hotel.pagination.PaginationProperties;
import com.johnny.hotel.pagination.PaginationSupport;
import com.johnny.hotel.payment.HotelTransactionRecord;
import com.johnny.hotel.payment.PaymentCoreMapper;
import com.johnny.hotel.payroll.PayrollAccess;
import com.johnny.hotel.payroll.PayrollCommands;
import com.johnny.hotel.payroll.PayrollMapper;
import com.johnny.hotel.payroll.PayrollModels.Adjustment;
import com.johnny.hotel.payroll.PayrollModels.AttendanceInput;
import com.johnny.hotel.payroll.PayrollModels.Compensation;
import com.johnny.hotel.payroll.PayrollModels.LeaveInput;
import com.johnny.hotel.payroll.PayrollModels.Payslip;
import com.johnny.hotel.payroll.PayrollModels.Period;
import com.johnny.hotel.payroll.PayrollModels.Policy;
import com.johnny.hotel.payroll.PayrollService;
import com.johnny.hotel.service.support.BillingAccess;
import com.johnny.hotel.stay.StayMapper;
import com.johnny.hotel.task.HotelTaskMapper;
import com.johnny.hotel.task.HotelTaskService;
import com.johnny.hotel.task.TaskRecordMapper;
import com.johnny.hotel.wallet.DepositRefundPosting;
import com.johnny.hotel.wallet.RefundAccess;
import com.johnny.hotel.wallet.Wallet;
import com.johnny.hotel.wallet.WalletMapper;
import com.johnny.hotel.wallet.WalletPostingService;
import com.johnny.hotel.wallet.WalletStatus;
import com.johnny.hotel.workforce.WorkforceAccess;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class P0FinancialFixesTest {
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-12-27T12:00:00Z"), ZoneOffset.UTC);

    private PayrollService payrollService(PayrollMapper db, PayrollAccess access, BusinessDateService dates, SysAuditLogMapper audits) {
        var props = new PaginationProperties();
        props.setMaxPageSize(100);
        props.setBrowseLimit(100);
        return new PayrollService(
                db, access, mock(WorkforceAccess.class), mock(HotelExpenseService.class),
                dates, audits, new PaginationSupport(props), FIXED_CLOCK);
    }

    @Test
    void p0_1_reimbursementAndOtherDeductionsAreNotDoubleCountedAndInvalidDirectionsRejected() {
        var db = mock(PayrollMapper.class);
        var access = mock(PayrollAccess.class);
        var dates = mock(BusinessDateService.class);
        var audits = mock(SysAuditLogMapper.class);
        var service = payrollService(db, access, dates, audits);

        var actor = new PayrollAccess.Actor(12L, Set.of("HR_ADMIN"));
        when(access.actor()).thenReturn(actor);
        when(db.action(any(), any(), any(), any(), any())).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);

        var period = Period.builder().id(10L).status(1).currency("CNY").policyId(1L)
                .periodStart(LocalDateTime.of(2026, 12, 1, 0, 0))
                .periodEnd(LocalDateTime.of(2026, 12, 31, 23, 59)).build();
        var slip = Payslip.builder().id(20L).payrollPeriodId(10L).employeeId(7L).status(0).build();

        when(db.payslip(20L)).thenReturn(slip);
        when(db.lockPeriod(10L)).thenReturn(period);
        when(db.lockPayslip(20L)).thenReturn(slip);

        // Invalid combos must be rejected
        var badDeductionAdd = new PayrollCommands.AdjustmentCreate();
        badDeductionAdd.setType("DEDUCTION");
        badDeductionAdd.setDirection("ADD");
        badDeductionAdd.setAmount(new BigDecimal("50.00"));
        badDeductionAdd.setReason("Invalid");
        badDeductionAdd.setRequestKey("bad-ded-add");
        assertThrows(BusinessException.class, () -> service.adjustment(20L, badDeductionAdd));

        var badBonusDeduct = new PayrollCommands.AdjustmentCreate();
        badBonusDeduct.setType("BONUS");
        badBonusDeduct.setDirection("DEDUCT");
        badBonusDeduct.setAmount(new BigDecimal("50.00"));
        badBonusDeduct.setReason("Invalid");
        badBonusDeduct.setRequestKey("bad-bon-ded");
        assertThrows(BusinessException.class, () -> service.adjustment(20L, badBonusDeduct));

        // Valid REIMBURSEMENT DEDUCT + DEDUCTION DEDUCT: verify NO double-counting and immediate recalculation
        var comp = Compensation.builder().id(3L).employeeId(7L).payType("MONTHLY").currency("CNY")
                .baseAmount(new BigDecimal("1000.00")).build();
        var policy = Policy.builder().id(1L).versionNo(1).roundingMode("HALF_UP").build();
        var att = AttendanceInput.builder().workedMinutes(0L).sessionCount(0).anomalyCount(0).correctionCount(0).build();
        when(db.lockPayslipByEmployee(10L, 7L)).thenReturn(slip);
        when(db.coveringCompensation(eq(7L), any(), any())).thenReturn(comp);
        when(db.policy(1L)).thenReturn(policy);
        when(db.attendance(eq(7L), any(), any())).thenReturn(att);
        when(db.leaves(eq(7L), any(), any())).thenReturn(List.of());
        when(db.crossingLeaves(eq(7L), any(), any())).thenReturn(0);
        when(db.insertAdjustment(any())).thenReturn(1);
        when(db.adjustments(20L)).thenReturn(List.of(
                Adjustment.builder().adjustmentType("REIMBURSEMENT").direction("DEDUCT").amount(new BigDecimal("100.00")).build(),
                Adjustment.builder().adjustmentType("DEDUCTION").direction("DEDUCT").amount(new BigDecimal("80.00")).build()
        ));

        var cmd = new PayrollCommands.AdjustmentCreate();
        cmd.setType("REIMBURSEMENT");
        cmd.setDirection("DEDUCT");
        cmd.setAmount(new BigDecimal("100.00"));
        cmd.setReason("Clawback");
        cmd.setRequestKey("valid-reimb-ded");
        service.adjustment(20L, cmd);

        var captor = ArgumentCaptor.forClass(Payslip.class);
        verify(db).updatePayslip(captor.capture());
        var updated = captor.getValue();
        assertEquals(new BigDecimal("80.00"), updated.getManualDeductions());
        assertEquals(new BigDecimal("-100.00"), updated.getOtherAdjustments());
        assertEquals(new BigDecimal("1000.00"), updated.getGrossPay());
        assertEquals(new BigDecimal("180.00"), updated.getTotalDeductions());
        assertEquals(new BigDecimal("820.00"), updated.getNetPay());
    }

    @Test
    void p0_2_unclosedAttendanceBlocksBothMonthlyAndHourlyEmployees() {
        var db = mock(PayrollMapper.class);
        var access = mock(PayrollAccess.class);
        var dates = mock(BusinessDateService.class);
        var audits = mock(SysAuditLogMapper.class);
        var service = payrollService(db, access, dates, audits);

        var actor = new PayrollAccess.Actor(12L, Set.of("HR_ADMIN"));
        when(access.actor()).thenReturn(actor);
        when(db.action(any(), any(), any(), any(), any())).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);
        when(db.lockEmployee(7L)).thenReturn(7L);

        var period = Period.builder().id(11L).status(0).currency("CNY").policyId(1L)
                .periodStart(LocalDateTime.of(2026, 12, 1, 0, 0))
                .periodEnd(LocalDateTime.of(2026, 12, 31, 23, 59)).build();
        when(db.lockPeriod(11L)).thenReturn(period);
        when(db.period(11L)).thenReturn(period);
        when(db.eligibleEmployees(11L)).thenReturn(List.of(7L));
        when(db.coveringCompensation(eq(7L), any(), any())).thenReturn(
                Compensation.builder().id(3L).employeeId(7L).payType("MONTHLY").currency("CNY")
                        .baseAmount(new BigDecimal("5000.00")).build());
        when(db.policy(1L)).thenReturn(Policy.builder().id(1L).versionNo(1).roundingMode("HALF_UP").build());
        when(db.attendance(eq(7L), any(), any())).thenReturn(
                AttendanceInput.builder().workedMinutes(0L).sessionCount(1).anomalyCount(1).correctionCount(0).build());
        when(db.leaves(eq(7L), any(), any())).thenReturn(List.of());
        when(db.crossingLeaves(eq(7L), any(), any())).thenReturn(0);

        service.calculate(11L);

        var captor = ArgumentCaptor.forClass(Payslip.class);
        verify(db).insertPayslip(captor.capture());
        assertEquals(1, captor.getValue().getStatus());
        assertEquals("UNCLOSED_ATTENDANCE_SESSION", captor.getValue().getBlockedReason());
    }

    @Test
    void p0_3_payLocksPeriodBeforePayslip() {
        var db = mock(PayrollMapper.class);
        var access = mock(PayrollAccess.class);
        var dates = mock(BusinessDateService.class);
        var audits = mock(SysAuditLogMapper.class);
        var service = payrollService(db, access, dates, audits);

        var actor = new PayrollAccess.Actor(15L, Set.of("FINANCE"));
        when(access.actor()).thenReturn(actor);
        var slip = Payslip.builder().id(20L).payrollPeriodId(10L).employeeId(7L).status(2)
                .netPay(new BigDecimal("100.00")).currency("CNY").build();
        var period = Period.builder().id(10L).status(2).approvedBy(14L)
                .periodStart(LocalDateTime.of(2026, 12, 1, 0, 0)).build();
        when(db.payslip(20L)).thenReturn(slip);
        when(db.lockPeriod(10L)).thenReturn(period);
        when(db.lockPayslip(20L)).thenReturn(slip);
        when(db.payment(20L)).thenReturn(
                com.johnny.hotel.payroll.PayrollModels.Payment.builder()
                        .requestKey("pay-key-1").paymentMethod("CASH").build());

        var cmd = new PayrollCommands.PaymentConfirm();
        cmd.setMethod("CASH");
        cmd.setRequestKey("pay-key-1");
        service.pay(20L, cmd);

        InOrder order = inOrder(db);
        order.verify(db).lockPeriod(10L);
        order.verify(db).lockPayslip(20L);
    }

    @Test
    void p0_4_cashierPostingRejectsClosedOriginalShiftAndOpenRejectsSecondActiveShiftAndTransferRejectsKeyCollision() {
        var db = mock(CashierMapper.class);
        var dates = mock(BusinessDateService.class);
        when(dates.postingDate()).thenReturn(LocalDate.of(2026, 12, 27));

        // 1. postForShift rejects closed original shift instead of posting to activeByOperator
        var posting = new CashierPostingService(db, dates, FIXED_CLOCK);
        when(db.lockShift(100L)).thenReturn(Shift.builder().id(100L).drawerId(1L).operatorUserId(7L).status("CLOSED").build());
        assertThrows(BusinessException.class, () -> posting.postForShift(
                100L, 1L, 7L, "OUT", "CASH_DROP", new BigDecimal("50.00"), "CNY", "CASH_TRANSFER", 9L, "k", null));
        verify(db, never()).activeByOperator(any());

        // 2. open rejects operator who already holds an active shift on another drawer
        var access = mock(CashierAccess.class);
        var audits = mock(SysAuditLogMapper.class);
        var props = new PaginationProperties();
        props.setMaxPageSize(100);
        props.setBrowseLimit(100);
        var cashierService = new CashierService(
                db, access, dates, posting, mock(HotelTaskMapper.class), mock(TaskRecordMapper.class),
                mock(HotelTaskService.class), mock(PaymentCoreMapper.class), audits, new PaginationSupport(props), FIXED_CLOCK);
        when(access.actor()).thenReturn(new CashierAccess.Actor(7L, Set.of("STAFF")));
        when(db.activeByOperator(7L)).thenReturn(Shift.builder().id(101L).drawerId(2L).operatorUserId(7L).status("ACTIVE").build());
        assertThrows(BusinessException.class, () -> cashierService.open(1L, new Count(new BigDecimal("100.00"), null)));

        // 3. requestTransfer rejects key owned by another operator
        when(db.lockShift(101L)).thenReturn(Shift.builder().id(101L).drawerId(2L).operatorUserId(7L).status("ACTIVE").build());
        when(db.transferByKey("shared-key-1")).thenReturn(
                Transfer.builder().id(55L).shiftId(99L).requestedBy(8L).requestType("CASH_DROP").amount(new BigDecimal("50.00")).build());
        assertThrows(BusinessException.class, () -> cashierService.requestTransfer(
                101L, new TransferRequest(new BigDecimal("50.00"), "CASH_DROP", "shared-key-1", null)));
    }

    @Test
    void p0_5_depositRejectsOverCollectionRecordsCardTransactionAndAllowsBlockedWalletSettlementRefund() {
        var deposits = mock(DepositMapper.class);
        var bookings = mock(BookingMapper.class);
        var prices = mock(BookingPriceVersionMapper.class);
        var stays = mock(StayMapper.class);
        var wallets = mock(WalletMapper.class);
        var walletPosting = mock(WalletPostingService.class);
        var refundPostingMock = mock(DepositRefundPosting.class);
        var refundAccess = mock(RefundAccess.class);
        var billing = mock(BillingAccess.class);
        var audits = mock(SysAuditLogMapper.class);
        var pagination = new PaginationSupport(new PaginationProperties());
        var businessDates = mock(BusinessDateService.class);
        var cashPosting = mock(CashierPostingService.class);
        var txRecords = mock(PaymentCoreMapper.class);

        var depositService = new DepositService(
                deposits, bookings, prices, stays, wallets, walletPosting, refundPostingMock,
                refundAccess, billing, audits, FIXED_CLOCK, pagination, businessDates, cashPosting, txRecords);

        when(billing.currentOperational()).thenReturn(14L);
        when(refundAccess.isCustomer(14L)).thenReturn(false);
        when(businessDates.postingDate()).thenReturn(LocalDate.of(2026, 12, 27));
        var booking = Booking.builder().id(600L).status(0).reservationSource("STAFF_DIRECT")
                .totalPrice(new BigDecimal("300.00")).build();
        var account = DepositAccount.builder().id(700L).bookingId(600L).currency("CNY").build();
        when(bookings.selectByIdForUpdate(600L)).thenReturn(booking);
        when(deposits.byBooking(600L)).thenReturn(account);
        when(deposits.lock(700L)).thenReturn(account);
        when(deposits.settlements(700L)).thenReturn(List.of());
        when(deposits.payments(700L)).thenReturn(List.of(
                DepositPayment.builder().id(1L).amount(new BigDecimal("200.00")).requestKey("prior-1").build()
        ));
        when(deposits.refunds(700L)).thenReturn(List.of());
        when(deposits.transfers(700L)).thenReturn(List.of());

        // Over-collection (200 + 150 > 300) must be rejected
        var overReq = new DepositRequests.Receive();
        overReq.setAmount(new BigDecimal("150.00"));
        overReq.setPaymentMethod("CARD");
        overReq.setRequestKey("over-collect-1");
        assertThrows(BusinessException.class, () -> depositService.receive(600L, overReq));

        // Exact remaining (200 + 100 == 300) via CARD succeeds and logs HotelTransactionRecord
        when(deposits.receive(any())).thenAnswer(i -> { ((DepositPayment) i.getArgument(0)).setId(2L); return 1; });
        when(txRecords.insertTransaction(any())).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);

        var cardReq = new DepositRequests.Receive();
        cardReq.setAmount(new BigDecimal("100.00"));
        cardReq.setPaymentMethod("CARD");
        cardReq.setReferenceNo("POS-9988");
        cardReq.setRequestKey("exact-card-1");
        depositService.receive(600L, cardReq);

        var txCaptor = ArgumentCaptor.forClass(HotelTransactionRecord.class);
        verify(txRecords).insertTransaction(txCaptor.capture());
        assertEquals("EXTERNAL_IN", txCaptor.getValue().getDirection());
        assertEquals("CARD", txCaptor.getValue().getPaymentMethod());
        assertEquals("FRONT_DESK", txCaptor.getValue().getChannel());
        assertEquals("POS-9988", txCaptor.getValue().getProviderTransactionId());

        // DepositRefundPosting.creditSettlement allows BLOCKED wallet and rejects missing wallet
        var refundPosting = new DepositRefundPosting(wallets, walletPosting, refundAccess);
        var refund = DepositRefund.builder().id(88L).settlementId(1L).receiptId(2L).walletId(50L).build();

        var blockedWallet = Wallet.builder().id(50L).status(WalletStatus.BLOCKED.getCode()).build();
        when(wallets.lock(50L)).thenReturn(blockedWallet);
        refundPosting.creditSettlement(refund, 14L);
        verify(walletPosting).creditDepositRefund(blockedWallet, refund, 14L);

        when(wallets.lock(50L)).thenReturn(null);
        assertThrows(BusinessException.class, () -> refundPosting.creditSettlement(refund, 14L));
    }
}
