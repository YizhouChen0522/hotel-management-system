package com.johnny.hotel.reservation;

import com.johnny.hotel.entity.Booking;
import com.johnny.hotel.enums.BookingStatus;

/** A refund obligation must belong to a recorded customer cancellation or hotel rejection. */
public final class ReservationRefundAuthority {
    private ReservationRefundAuthority() {
    }

    public static boolean hasRecordedExit(Booking booking, ReservationCancellation fact) {
        if (booking == null || fact == null) {
            return false;
        }
        if (booking.getStatus() == BookingStatus.CANCELLED.getCode()) {
            return true;
        }
        return booking.getStatus() == BookingStatus.REJECTED_BY_STAFF.getCode()
                && "HOTEL".equals(fact.getInitiator());
    }
}
