package com.johnny.hotel.service;
import com.johnny.hotel.entity.*;
import com.johnny.hotel.mapper.*;
import com.johnny.hotel.vo.*;
import com.johnny.hotel.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.johnny.hotel.service.support.BillingRules.*;

@Service
@RequiredArgsConstructor
public class FolioQueryService {
    private final FolioMapper folios;
    private final com.johnny.hotel.stay.StayAccess stays;
    private final BookingMapper bookings;
    private final FolioItemMapper items;
    private final PaymentMapper payments;
    private final ExpenseMapper expenses;
    private final com.johnny.hotel.service.support.BillingAccess access;

    @Transactional
    public FolioVO byBookingForCustomer(Long bookingId, Long currentUserId) {
        access.currentCustomer(currentUserId);
        Folio folio = folios.selectByBookingIdForUpdate(bookingId);
        if (folio == null) throw new BusinessException(404, "FOLIO_NOT_FOUND", "Folio not found");
        Booking booking = bookings.selectById(folio.getBookingId());
        if (booking == null || !currentUserId.equals(booking.getUserId())) throw new BusinessException(404, "FOLIO_NOT_FOUND", "Folio not found");
        return view(folio, null);
    }
    @Transactional
    public FolioVO byBookingForOperations(Long bookingId) {
        access.currentOperational();
        return view(folios.selectByBookingIdForUpdate(bookingId), null);
    }
    @Transactional
    public FolioVO byFolioForOperations(Long folioId) {
        access.currentOperational();
        return view(folios.selectByIdForUpdate(folioId), null);
    }

    @Transactional
    public FolioVO byBooking(Long bookingId, Long customerId) {
        return view(folios.selectByBookingIdForUpdate(bookingId), customerId);
    }
    @Transactional
    public FolioVO byFolio(Long folioId, Long customerId) {
        return view(folios.selectByIdForUpdate(folioId), customerId);
    }
    @Transactional
    public FolioVO byStay(Long stayId) {
        stays.read(stayId);
        Folio folio=folios.selectByStayIdForUpdate(stayId);
        if(folio==null)throw new BusinessException(404,"FOLIO_NOT_FOUND","Folio not found");
        return view(folio,null);
    }
    private FolioVO view(Folio f, Long customerId) {
        require(f != null, "Folio does not exist");
        Booking b = bookings.selectById(f.getBookingId()); // Immutable owner, deliberately no Booking lock after Folio.
        require(b != null, "Booking does not exist");
        if (customerId != null && !customerId.equals(b.getUserId())) throw new BusinessException(403, "Forbidden");
        return FolioVO.builder().id(f.getId()).stayId(f.getStayId()).bookingId(f.getBookingId()).currency(f.getCurrency()).status(f.getStatus())
                .totalAmount(f.getTotalAmount()).paidAmount(f.getPaidAmount()).refundedAmount(f.getRefundedAmount()).arTransferredAmount(f.getArTransferredAmount()).balanceAmount(f.getBalanceAmount()).closedTime(f.getClosedTime())
                .items(items.selectByFolioIdForUpdate(f.getId()).stream().map(FolioVO.Item::from).toList())
                .expenses(expenses.selectByFolioForUpdate(f.getId()).stream().map(ExpenseVO::from).toList())
                .payments(payments.selectByFolioIdForUpdate(f.getId()).stream().map(PaymentVO::from).toList()).build();
    }
}
