package com.johnny.hotel.frontdesk;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import com.johnny.hotel.guest.GuestAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
public class FrontDeskReadService {
    private final FrontDeskReadMapper reads;
    private final HotelTimeContextService timeContext;
    private final GuestAccess access;

    @Transactional(readOnly = true)
    public FrontDeskViews.Dashboard dashboard(Long actor) {
        access.employee(actor);
        var time = timeContext.current();
        LocalDate date = time.businessDate();
        LocalDate hotelDate = time.hotelDate();
        var departures = reads.departures(date);
        var inHouse = reads.inHouse();
        var financialAttention = reads.financialAttention();
        var overdueStays = reads.overdueStays(hotelDate);
        departures.forEach(stay -> addCheckoutAttention(stay, date, hotelDate));
        inHouse.forEach(stay -> addCheckoutAttention(stay, date, hotelDate));
        financialAttention.forEach(stay -> addCheckoutAttention(stay, date, hotelDate));
        overdueStays.forEach(stay -> addCheckoutAttention(stay, date, hotelDate));

        var rooms = reads.rooms(date);
        long housekeeping = rooms.stream().filter(this::needsHousekeeping).count();
        long blocked = rooms.stream().filter(room -> room.getRoomStatus() == 3
                || room.getBlockingWorkOrderCount() > 0).count();
        var summary = new FrontDeskViews.Summary(
                reads.pendingCount(), reads.arrivalCount(date), reads.departureCount(date),
                reads.inHouseGuestCount(), housekeeping, blocked, reads.outstandingFolioCount(),
                reads.overdueStayCount(hotelDate));
        List<FrontDeskViews.Room> attention = rooms.stream()
                .filter(room -> room.getRoomStatus() == 3 || room.getBlockingWorkOrderCount() > 0
                        || needsHousekeeping(room))
                .limit(12)
                .toList();
        return new FrontDeskViews.Dashboard(time, summary, reads.pendingReservations(),
                reads.arrivals(date), departures, inHouse, attention, financialAttention, overdueStays);
    }

    @Transactional(readOnly = true)
    public FrontDeskViews.RoomBoard roomBoard(Long actor) {
        access.employee(actor);
        var time = timeContext.current();
        return new FrontDeskViews.RoomBoard(time, reads.rooms(time.businessDate()));
    }

    private boolean needsHousekeeping(FrontDeskViews.Room room) {
        return room.getRoomStatus() == 3 && room.getTurnoverId() != null
                && (room.getTurnoverStatus() == null || room.getTurnoverStatus() < 2
                    || room.getInspectionStatus() == null || room.getInspectionStatus() != 1);
    }

    private void addCheckoutAttention(FrontDeskViews.Stay stay, LocalDate businessDate,
                                      LocalDate hotelDate) {
        String attention;
        String code;
        if (stay.getPlannedCheckout() != null && stay.getPlannedCheckout().isBefore(hotelDate)) {
            code = "OVERDUE_UNCONFIRMED_OCCUPANCY";
            attention = "Unconfirmed overdue occupancy; contact the guest and arrange a confirmed one-night extension or lawful checkout";
        } else if (stay.getFolioBalance() == null) {
            code = "FOLIO_MISSING";
            attention = "Folio missing; open Stay detail";
        } else if (stay.getPendingRefundCount() != null && stay.getPendingRefundCount() > 0) {
            code = "PENDING_REFUND";
            attention = "Pending refund must be resolved";
        } else if (stay.getFolioBalance().compareTo(BigDecimal.ZERO) != 0) {
            code = "FOLIO_BALANCE_UNSETTLED";
            attention = "Folio balance requires settlement";
        } else if (!businessDate.equals(stay.getPlannedCheckout())) {
            code = "DEPARTURE_DATE_MISMATCH";
            attention = "Effective departure differs from Business Date";
        } else {
            code = "READY_FOR_CHECKOUT_VALIDATION";
            attention = "Open Stay detail for final checkout validation";
        }
        stay.setCheckoutAttention(attention);
        stay.setCheckoutAttentionCode(code);
    }
}
