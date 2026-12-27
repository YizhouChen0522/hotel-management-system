package com.johnny.hotel;

import com.johnny.hotel.ar.ArLedgerEntry;
import com.johnny.hotel.ar.ArMapper;
import com.johnny.hotel.booking.deposit.DepositAccount;
import com.johnny.hotel.booking.deposit.DepositMapper;
import com.johnny.hotel.booking.deposit.DepositPayment;
import com.johnny.hotel.booking.deposit.DepositService;
import com.johnny.hotel.businessdate.BusinessDateControl;
import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.cashier.CashierModels;
import com.johnny.hotel.cashier.CashierPostingService;
import com.johnny.hotel.config.HotelDateTimeTypeHandler;
import com.johnny.hotel.dto.ChangeBookingRoomTypeRequest;
import com.johnny.hotel.dto.ReassignRoomRequest;
import com.johnny.hotel.dto.RecordPaymentRequest;
import com.johnny.hotel.entity.*;
import com.johnny.hotel.enums.BookingStatus;
import com.johnny.hotel.enums.RoomStatus;
import com.johnny.hotel.enums.RoomTypeStatus;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.exception.GlobalExceptionHandler;
import com.johnny.hotel.financeexpense.*;
import com.johnny.hotel.group.RoomTypeCapacityGuard;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.guest.GuestMapper;
import com.johnny.hotel.guest.GuestRegistration;
import com.johnny.hotel.guest.GuestService;
import com.johnny.hotel.mapper.*;
import com.johnny.hotel.organization.OrganizationMapper;
import com.johnny.hotel.pagination.PaginationProperties;
import com.johnny.hotel.pagination.PaginationSupport;
import com.johnny.hotel.payment.*;
import com.johnny.hotel.reservation.ReservationLifecycleService;
import com.johnny.hotel.reservation.ReservationPolicyService;
import com.johnny.hotel.repair.RepairOrderMapper;
import com.johnny.hotel.service.BookingPricingService;
import com.johnny.hotel.service.FolioFinancialService;
import com.johnny.hotel.service.FolioService;
import com.johnny.hotel.service.RoomTurnoverTaskService;
import com.johnny.hotel.service.StayHistoryService;
import com.johnny.hotel.service.impl.BookingServiceImpl;
import com.johnny.hotel.service.impl.FolioFinancialServiceImpl;
import com.johnny.hotel.service.impl.PaymentServiceImpl;
import com.johnny.hotel.service.impl.SysUserServiceImpl;
import com.johnny.hotel.service.support.BillingAccess;
import com.johnny.hotel.service.support.CheckoutFinalizer;
import com.johnny.hotel.service.support.PriceSnapshotValidator;
import com.johnny.hotel.stay.RoomConflictReader;
import com.johnny.hotel.stay.StayApplicationService;
import com.johnny.hotel.stay.StayMapper;
import com.johnny.hotel.stay.StayPlan;
import com.johnny.hotel.wallet.RefundAccess;
import com.johnny.hotel.wallet.RefundMapper;
import com.johnny.hotel.wallet.WalletAccess;
import com.johnny.hotel.workforce.AttendanceService;
import com.johnny.hotel.workforce.WorkforceAccess;
import com.johnny.hotel.workforce.WorkforceApprovalRouting;
import com.johnny.hotel.workforce.WorkforceMapper;
import com.johnny.hotel.workforce.WorkforceModels;
import com.johnny.hotel.workforce.WorkforceProperties;
import com.johnny.hotel.workforce.WorkforceTaskService;
import com.johnny.hotel.workorder.RoomWorkOrderMapper;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.HttpRequestMethodNotSupportedException;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class P1FixesTest {

    // ===== P1-1: RBAC mixed-role escalation, self/system disable, expense anti-downgrade =====

    @Test
    void p1_1_mixedRoleUserCannotBeDisabledByLowerRoleAndSelfOrSystemBlocked() {
        SysUserMapper users = mock(SysUserMapper.class);
        SysRoleMapper roles = mock(SysRoleMapper.class);
        SysUserRoleMapper userRoles = mock(SysUserRoleMapper.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        OrganizationMapper org = mock(OrganizationMapper.class);
        SysUserServiceImpl svc = new SysUserServiceImpl(
                users, roles, userRoles, null, null, audits, null, org, null, null);

        SysUser target = new SysUser();
        target.setId(20L);
        target.setUsername("hybrid_mgr");
        when(users.selectById(20L)).thenReturn(target);
        // Operator is HR_ADMIN (can manage STAFF only), target has STAFF + MANAGER
        when(roles.selectRolesByUserId(10L)).thenReturn(List.of(role("HR_ADMIN")));
        when(roles.selectRolesByUserId(20L)).thenReturn(List.of(role("STAFF"), role("MANAGER")));

        assertThrows(BusinessException.class, () -> svc.disableUser(20L, 10L));
        verify(users, never()).updateStatusOnly(anyLong(), anyInt());

        // Self-disable blocked even for SUPER_ADMIN
        SysUser self = new SysUser();
        self.setId(1L);
        self.setUsername("admin");
        when(users.selectById(1L)).thenReturn(self);
        assertThrows(BusinessException.class, () -> svc.disableUser(1L, 1L));

        // system_night_audit disable blocked even for SUPER_ADMIN
        SysUser sysNight = new SysUser();
        sysNight.setId(99L);
        sysNight.setUsername("system_night_audit");
        when(users.selectById(99L)).thenReturn(sysNight);
        assertThrows(BusinessException.class, () -> svc.disableUser(99L, 1L));
    }

    @Test
    void p1_1_managerPlusOwnerNotDowngradedInHotelExpenseService() {
        HotelExpenseMapper db = mock(HotelExpenseMapper.class);
        GuestAccess access = mock(GuestAccess.class);
        BusinessDateService dates = mock(BusinessDateService.class);
        PaymentCoreMapper tx = mock(PaymentCoreMapper.class);
        CashierPostingService cash = mock(CashierPostingService.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        PaginationProperties pp = new PaginationProperties();
        pp.setMaxPageSize(100);
        pp.setBrowseLimit(100);
        HotelExpenseService svc = new HotelExpenseService(
                db, access, dates, tx, cash, audits,
                mock(RoomWorkOrderMapper.class), mock(RepairOrderMapper.class),
                new PaginationSupport(pp), Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC));

        // User holds BOTH MANAGER and OWNER -> should NOT be downgraded to managerOnly!
        when(access.activeRoles(50L)).thenReturn(Set.of("MANAGER", "OWNER"));
        HotelExpense otherExpense = HotelExpense.builder().id(77L).createdBy(99L).status(0)
                .amount(new BigDecimal("100.00")).currency("CNY").build();
        when(db.find(77L)).thenReturn(otherExpense);
        when(db.completedReversal(77L)).thenReturn(BigDecimal.ZERO);
        when(db.reversals(77L)).thenReturn(List.of());

        ExpenseDetail detail = svc.detail(77L, 50L);
        assertEquals(77L, detail.getExpense().getId());
    }

    // ===== P1-2: Room reassignment preserves BOOKED & RoomConflictReader uses REQUIRED =====

    @Test
    void p1_2_reassignRoomDoesNotReleaseOldRoomWhenAnotherApprovedBookingExists() {
        BookingMapper bookingMapper = mock(BookingMapper.class);
        RoomMapper roomMapper = mock(RoomMapper.class);
        RoomTypeMapper roomTypeMapper = mock(RoomTypeMapper.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        RoomConflictReader conflicts = mock(RoomConflictReader.class);
        StayMapper stays = mock(StayMapper.class);
        RoomTypeCapacityGuard capacity = mock(RoomTypeCapacityGuard.class);
        BusinessDateService businessDates = mock(BusinessDateService.class);
        when(businessDates.current()).thenReturn(BusinessDateControl.builder().businessDate(LocalDate.of(2026, 12, 27)).build());

        BookingServiceImpl svc = new BookingServiceImpl(
                Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC),
                mock(DepositService.class), stays, mock(StayApplicationService.class),
                conflicts, mock(PriceSnapshotValidator.class), bookingMapper, roomTypeMapper,
                roomMapper, audits, mock(BookingPriceVersionMapper.class), mock(BookingPricingService.class),
                mock(GuestMapper.class), mock(SysUserMapper.class), mock(GuestAccess.class),
                mock(ReservationPolicyService.class), mock(ReservationLifecycleService.class),
                mock(PaginationSupport.class), capacity, businessDates);

        Booking b = Booking.builder().id(10L).roomTypeId(1L).reservedRoomId(101L)
                .status(BookingStatus.APPROVED.getCode()).guestCount(1)
                .checkInDate(LocalDate.of(2026, 12, 28)).checkOutDate(LocalDate.of(2026, 12, 29)).build();
        Room oldRoom = Room.builder().id(101L).roomTypeId(1L).status(RoomStatus.BOOKED.getCode()).roomNumber("101").build();
        Room newRoom = Room.builder().id(102L).roomTypeId(1L).status(RoomStatus.AVAILABLE.getCode()).roomNumber("102").build();

        when(bookingMapper.selectByIdForUpdate(10L)).thenReturn(b);
        when(bookingMapper.selectById(10L)).thenReturn(b);
        when(roomMapper.selectByIdForUpdate(101L)).thenReturn(oldRoom);
        when(roomMapper.selectByIdForUpdate(102L)).thenReturn(newRoom);
        when(roomMapper.selectById(anyLong())).thenReturn(newRoom);
        when(bookingMapper.hasOtherApprovedReservation(101L, 10L)).thenReturn(true);
        when(conflicts.overlapping(eq(102L), eq(10L), any(), any())).thenReturn(List.of());
        when(roomMapper.transitionStatus(102L, RoomStatus.AVAILABLE.getCode(), RoomStatus.BOOKED.getCode())).thenReturn(1);
        when(bookingMapper.updateAssignedRoom(10L, 102L)).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);

        ReassignRoomRequest req = new ReassignRoomRequest();
        req.setNewRoomId(102L);
        svc.reassignRoom(10L, req, 1L);

        // Old room 101 MUST NOT be transitioned from BOOKED to AVAILABLE!
        verify(roomMapper, never()).transitionStatus(101L, RoomStatus.BOOKED.getCode(), RoomStatus.AVAILABLE.getCode());
    }

    @Test
    void p1_2_changeRoomTypeChecksMarketCapacity() {
        BookingMapper bookingMapper = mock(BookingMapper.class);
        RoomMapper roomMapper = mock(RoomMapper.class);
        RoomTypeMapper roomTypeMapper = mock(RoomTypeMapper.class);
        BookingPriceVersionMapper priceVersions = mock(BookingPriceVersionMapper.class);
        RoomTypeCapacityGuard capacity = mock(RoomTypeCapacityGuard.class);
        BusinessDateService businessDates = mock(BusinessDateService.class);
        when(businessDates.current()).thenReturn(BusinessDateControl.builder().businessDate(LocalDate.of(2026, 12, 27)).build());

        BookingServiceImpl svc = new BookingServiceImpl(
                Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC),
                mock(DepositService.class), mock(StayMapper.class), mock(StayApplicationService.class),
                mock(RoomConflictReader.class), mock(PriceSnapshotValidator.class), bookingMapper, roomTypeMapper,
                roomMapper, mock(SysAuditLogMapper.class), priceVersions,
                mock(BookingPricingService.class), mock(GuestMapper.class), mock(SysUserMapper.class),
                mock(GuestAccess.class), mock(ReservationPolicyService.class), mock(ReservationLifecycleService.class),
                mock(PaginationSupport.class), capacity, businessDates);

        Booking b = Booking.builder().id(11L).roomTypeId(1L).reservedRoomId(101L)
                .status(BookingStatus.APPROVED.getCode()).guestCount(1)
                .checkInDate(LocalDate.of(2026, 12, 28)).checkOutDate(LocalDate.of(2026, 12, 29)).build();
        RoomType newType = RoomType.builder().id(2L).status(RoomTypeStatus.ENABLED.getCode()).capacity(2).build();
        when(bookingMapper.selectByIdForUpdate(11L)).thenReturn(b);
        when(roomTypeMapper.selectById(2L)).thenReturn(newType);
        when(priceVersions.selectActiveByBookingId(11L)).thenReturn(BookingPriceVersion.builder().id(1L).currency("CNY").build());
        doThrow(new BusinessException("No market capacity")).when(capacity)
                .requireMarketCapacity(2L, LocalDate.of(2026, 12, 28), LocalDate.of(2026, 12, 29));

        ChangeBookingRoomTypeRequest req = new ChangeBookingRoomTypeRequest();
        req.setNewRoomTypeId(2L);
        req.setNewRoomId(201L);
        assertThrows(BusinessException.class, () -> svc.changeRoomType(11L, req, 1L));
    }

    @Test
    void p1_2_roomConflictReaderUsesRequiredNotRequiresNew() throws Exception {
        for (String name : List.of("activeAssignment", "overlapping", "arriving")) {
            var method = java.util.Arrays.stream(RoomConflictReader.class.getDeclaredMethods())
                    .filter(m -> m.getName().equals(name)).findFirst().orElseThrow();
            Transactional tx = method.getAnnotation(Transactional.class);
            assertNotNull(tx);
            assertEquals(Propagation.REQUIRED, tx.propagation(),
                    "RoomConflictReader." + name + " must not use REQUIRES_NEW");
        }
    }

    // ===== P1-3: DST safety & Attendance fall-back & Midnight BusinessDate check-in =====

    @Test
    void p1_3_attendanceCheckoutSucceedsAcrossDstFallBack() {
        ZoneId ny = ZoneId.of("America/New_York");
        // Checkout at 01:10 EST (06:10Z) after check-in at 01:40 EDT (05:40Z)
        Clock checkoutClock = Clock.fixed(Instant.parse("2026-11-01T06:10:00Z"), ny);
        WorkforceMapper mapper = mock(WorkforceMapper.class);
        WorkforceAccess access = mock(WorkforceAccess.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        AttendanceService svc = new AttendanceService(
                mapper, access, mock(WorkforceApprovalRouting.class), mock(WorkforceTaskService.class),
                audits, mock(PaginationSupport.class), new WorkforceProperties(), checkoutClock);

        when(access.actor()).thenReturn(new WorkforceAccess.Actor(12L, 1L, Set.of("STAFF")));
        WorkforceModels.AttendanceSession open = WorkforceModels.AttendanceSession.builder()
                .id(5L).employeeId(12L).status(0)
                .effectiveCheckIn(LocalDateTime.of(2026, 11, 1, 1, 40)).build();
        when(mapper.openForUpdate(12L)).thenReturn(open);
        when(mapper.insertPunch(any())).thenReturn(1);
        when(mapper.closeSession(eq(5L), any(), any())).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);
        when(mapper.lockSession(5L)).thenReturn(open);

        assertNotNull(svc.checkOut("dst-checkout-key-01", "127.0.0.1", "test"));
        verify(mapper).closeSession(eq(5L), eq(LocalDateTime.of(2026, 11, 1, 1, 10)), any());
    }

    @Test
    void p1_3_dstHandlerResolvesGapAndHistoricalOverlapWithoutThrowing() {
        ZoneId ny = ZoneId.of("America/New_York");
        var handler = new HotelDateTimeTypeHandler(Clock.fixed(Instant.parse("2026-11-09T17:00:00Z"), ny));
        // Spring gap 2026-03-08 02:30 -> 03:30 EDT = 07:30Z
        assertEquals(LocalDateTime.of(2026, 3, 8, 7, 30), handler.toUtc(LocalDateTime.of(2026, 3, 8, 2, 30)));
        // Historical fall-back overlap 2026-11-01 01:30 -> earlier offset 05:30Z
        assertEquals(LocalDateTime.of(2026, 11, 1, 5, 30), handler.toUtc(LocalDateTime.of(2026, 11, 1, 1, 30)));
    }

    // ===== P1-4: Expense idempotency & lock order, Payment ledger, AR current read, Fulfillment, 405 =====

    @Test
    void p1_4_hotelExpenseCreateReplaysOnDuplicateKeyException() {
        HotelExpenseMapper db = mock(HotelExpenseMapper.class);
        GuestAccess access = mock(GuestAccess.class);
        HotelExpenseService svc = new HotelExpenseService(
                db, access, mock(BusinessDateService.class), mock(PaymentCoreMapper.class),
                mock(CashierPostingService.class), mock(SysAuditLogMapper.class),
                mock(RoomWorkOrderMapper.class), mock(RepairOrderMapper.class),
                mock(PaginationSupport.class), Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC));

        when(access.activeRoles(1L)).thenReturn(Set.of("FINANCE"));
        when(db.byRequest(1L, "exp-dup-key-1")).thenReturn(null);
        when(db.insert(any())).thenThrow(new DuplicateKeyException("uk_request_key"));
        HotelExpense existing = HotelExpense.builder().id(88L).createdBy(1L).requestKey("exp-dup-key-1")
                .amount(new BigDecimal("120.00")).currency("CNY").category("SUPPLIES").status(0).build();
        when(db.lockByRequest(1L, "exp-dup-key-1")).thenReturn(existing);

        var cmd = new ExpenseCommands.Create(
                new BigDecimal("120.00"), "CNY", ExpenseCategory.SUPPLIES, "Paper",
                null, LocalDate.of(2026, 12, 27), null, null, null, null, "exp-dup-key-1");
        HotelExpense replayed = svc.create(cmd, 1L);
        assertEquals(88L, replayed.getId());
    }

    @Test
    void p1_4_rejectReversalLocksExpenseBeforeReversal() {
        HotelExpenseMapper db = mock(HotelExpenseMapper.class);
        GuestAccess access = mock(GuestAccess.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        HotelExpenseService svc = new HotelExpenseService(
                db, access, mock(BusinessDateService.class), mock(PaymentCoreMapper.class),
                mock(CashierPostingService.class), audits,
                mock(RoomWorkOrderMapper.class), mock(RepairOrderMapper.class),
                mock(PaginationSupport.class), Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC));

        when(access.activeRoles(2L)).thenReturn(Set.of("FINANCE"));
        ExpenseReversal rev = ExpenseReversal.builder().id(30L).expenseId(77L).initiatedBy(1L).status(0)
                .amount(new BigDecimal("50.00")).build();
        when(db.reversal(30L)).thenReturn(rev);
        when(db.lock(77L)).thenReturn(HotelExpense.builder().id(77L).status(3).build());
        when(db.lockReversal(30L)).thenReturn(rev);
        when(db.rejectReversal(30L, 2L, "Denied")).thenReturn(1);
        when(db.action(eq(77L), eq("REVERSAL_REJECTED"), anyString(), eq(2L), anyString())).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);

        svc.rejectReversal(30L, new ExpenseReversalCommands.Reject("rej-key-01", "Denied"), 2L);
        InOrder order = inOrder(db);
        order.verify(db).lock(77L);
        order.verify(db).lockReversal(30L);
    }

    @Test
    void p1_4_recordPaymentWritesHotelTransactionRecord() {
        BookingMapper bookings = mock(BookingMapper.class);
        FolioMapper folios = mock(FolioMapper.class);
        PaymentMapper payments = mock(PaymentMapper.class);
        FolioFinancialService financial = mock(FolioFinancialService.class);
        SysAuditLogMapper audits = mock(SysAuditLogMapper.class);
        BillingAccess access = mock(BillingAccess.class);
        BusinessDateService businessDates = mock(BusinessDateService.class);
        CashierPostingService cashier = mock(CashierPostingService.class);
        PaymentCoreMapper tx = mock(PaymentCoreMapper.class);

        PaymentServiceImpl svc = new PaymentServiceImpl(
                Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC),
                bookings, folios, payments, financial, audits, access, businessDates, cashier, tx);

        when(businessDates.postingDate()).thenReturn(LocalDate.of(2026, 12, 27));
        when(folios.selectByIdForUpdate(55L)).thenReturn(Folio.builder().id(55L).bookingId(10L).currency("CNY").status(0).build());
        when(bookings.selectById(10L)).thenReturn(Booking.builder().id(10L).userId(5L).build());
        doAnswer(inv -> { Payment p = inv.getArgument(0); p.setId(901L); return 1; }).when(payments).insert(any());
        when(tx.insertTransaction(any())).thenReturn(1);
        when(audits.insert(any())).thenReturn(1);

        RecordPaymentRequest req = RecordPaymentRequest.builder()
                .amount(new BigDecimal("180.00"))
                .paymentMethod("CREDIT_CARD")
                .referenceNo("POS-888")
                .idempotencyKey("123e4567-e89b-12d3-a456-426614174000")
                .build();
        svc.recordPayment(55L, req, 1L);

        verify(tx).insertTransaction(argThat(r ->
                "EXTERNAL_IN".equals(r.getDirection())
                        && "FOLIO_PAYMENT".equals(r.getSourceType())
                        && Long.valueOf(901L).equals(r.getSourceId())
                        && "CREDIT_CARD".equals(r.getPaymentMethod())
                        && "FRONT_DESK".equals(r.getChannel())
                        && new BigDecimal("180.00").compareTo(r.getAmount()) == 0));
    }

    @Test
    void p1_4_folioFinancialUsesLockedArTransfersNotSnapshotSum() {
        FolioMapper folios = mock(FolioMapper.class);
        FolioItemMapper items = mock(FolioItemMapper.class);
        PaymentMapper payments = mock(PaymentMapper.class);
        RefundMapper refunds = mock(RefundMapper.class);
        ArMapper ar = mock(ArMapper.class);

        FolioFinancialServiceImpl svc = new FolioFinancialServiceImpl(
                Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC),
                folios, items, payments, refunds, ar);

        Folio folio = Folio.builder().id(66L).status(0).build();
        when(folios.selectByIdForUpdate(66L)).thenReturn(folio);
        when(items.selectByFolioIdForUpdate(66L)).thenReturn(List.of(FolioItem.builder().amount(new BigDecimal("200.00")).build()));
        when(payments.selectByFolioIdForUpdate(66L)).thenReturn(List.of());
        when(refunds.forFolio(66L)).thenReturn(List.of());
        when(ar.lockFolioTransfers(66L)).thenReturn(List.of(ArLedgerEntry.builder().amount(new BigDecimal("200.00")).build()));
        when(folios.updateFinancialSummary(eq(66L), any(), any(), any(), eq(new BigDecimal("200.00")), eq(new BigDecimal("0.00")), any()))
                .thenReturn(1);

        svc.recalculateSummary(66L);
        verify(ar).lockFolioTransfers(66L);
        verify(ar, never()).folioTransfers(anyLong());
    }

    @Test
    void p1_4_fulfillmentRejectsExistingBookingWithoutMatchingDeposit() {
        PaymentCoreMapper db = mock(PaymentCoreMapper.class);
        BookingMapper bookings = mock(BookingMapper.class);
        DepositMapper deposits = mock(DepositMapper.class);
        ReservationPaymentFulfillmentService svc = new ReservationPaymentFulfillmentService(
                db, bookings, mock(BookingPriceVersionMapper.class), mock(BookingNightlyRateMapper.class),
                mock(DepositService.class), deposits, mock(GuestMapper.class), mock(SysUserMapper.class),
                mock(SysAuditLogMapper.class), Clock.fixed(Instant.parse("2026-12-27T04:00:00Z"), ZoneOffset.UTC));

        PaymentAttempt attempt = PaymentAttempt.builder().id(500L).checkoutSessionId(600L)
                .status("SUCCEEDED").fulfillmentStatus("PENDING")
                .amount(new BigDecimal("300.00")).currency("CNY").requestKey("att-key-2").build();
        ReservationCheckoutSession checkout = ReservationCheckoutSession.builder().id(600L).customerUserId(5L)
                .quotedTotal(new BigDecimal("300.00")).currency("CNY").requestKey("chk-key-1").build();
        Booking existing = Booking.builder().id(700L).userId(5L).totalPrice(new BigDecimal("300.00")).build();

        when(db.lockAttempt(500L)).thenReturn(attempt);
        when(db.lockCheckout(600L)).thenReturn(checkout);
        when(bookings.selectByPortalRequestKeyForUpdate("chk-key-1")).thenReturn(existing);
        when(deposits.byBooking(700L)).thenReturn(DepositAccount.builder().id(800L).bookingId(700L).build());
        when(deposits.payments(800L)).thenReturn(List.of(
                DepositPayment.builder().id(1L).requestKey("other-attempt-key").referenceNo("499").build()));

        assertThrows(BusinessException.class, () -> svc.fulfill(500L));
        verify(db, never()).fulfilled(anyLong(), anyLong());
    }

    @Test
    void p1_4_globalExceptionHandlerReturns405WithMethodNotAllowedCode() {
        var handler = new GlobalExceptionHandler();
        var result = handler.handleMethodNotAllowed(new HttpRequestMethodNotSupportedException("POST"));
        assertEquals(405, result.getCode());
        assertEquals("METHOD_NOT_ALLOWED", result.getErrorCode());
    }

    // ===== P1-5: Operational staff allowed to initiate pending folio refund =====

    @Test
    void p1_5_refundAccessAllowsOperationalStaffToInitiateWhileBlockingHrAdminAndOtherCustomers() {
        WalletAccess walletAccess = mock(WalletAccess.class);
        SysRoleMapper roles = mock(SysRoleMapper.class);
        SysUserMapper users = mock(SysUserMapper.class);
        RefundAccess access = new RefundAccess(walletAccess, roles, users);

        SysUser owner = new SysUser(); owner.setId(5L); owner.setStatus(1);
        SysUser staff = new SysUser(); staff.setId(10L); staff.setStatus(1);
        SysUser hr = new SysUser(); hr.setId(11L); hr.setStatus(1);
        SysUser otherCustomer = new SysUser(); otherCustomer.setId(6L); otherCustomer.setStatus(1);
        when(users.selectById(5L)).thenReturn(owner);
        when(users.selectById(10L)).thenReturn(staff);
        when(users.selectById(11L)).thenReturn(hr);
        when(users.selectById(6L)).thenReturn(otherCustomer);
        when(roles.selectRolesByUserId(5L)).thenReturn(List.of(role("CUSTOMER")));
        when(roles.selectRolesByUserId(10L)).thenReturn(List.of(role("STAFF")));
        when(roles.selectRolesByUserId(11L)).thenReturn(List.of(role("HR_ADMIN")));
        when(roles.selectRolesByUserId(6L)).thenReturn(List.of(role("CUSTOMER")));

        assertDoesNotThrow(() -> access.create(5L, 5L));
        assertDoesNotThrow(() -> access.create(10L, 5L));
        assertThrows(AccessDeniedException.class, () -> access.create(11L, 5L));
        assertThrows(AccessDeniedException.class, () -> access.create(6L, 5L));
        // Staff still cannot approve (maker-checker preserved!)
        assertThrows(AccessDeniedException.class, () -> access.approve(10L, 5L));
    }

    private SysRole role(String code) {
        SysRole r = new SysRole();
        r.setRoleCode(code);
        return r;
    }
}
