package com.johnny.hotel;

import com.johnny.hotel.entity.Booking;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.mapper.BookingMapper;
import com.johnny.hotel.mapper.RoomMapper;
import com.johnny.hotel.mapper.SysAuditLogMapper;
import com.johnny.hotel.reservation.ReservationLifecycleMapper;
import com.johnny.hotel.reservation.ReservationLifecycleService;
import com.johnny.hotel.stay.StayApplicationService;
import com.johnny.hotel.stay.StayMapper;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Verifies reservation/stay state transition guards against the services that own them
 * (ReservationLifecycleService for reject/cancel and StayApplicationService for check-out).
 */
@ExtendWith(MockitoExtension.class)
class BookingStateTest {
    @Mock BookingMapper bookings;
    @Mock RoomMapper rooms;
    @Mock StayMapper stays;
    @Mock ReservationLifecycleMapper lifecycleFacts;
    @Mock GuestAccess access;
    @Mock SysAuditLogMapper audits;

    @InjectMocks ReservationLifecycleService lifecycleService;
    @InjectMocks StayApplicationService stayService;

    private void stubBooking(int state) {
        var booking = new Booking();
        booking.setId(1L);
        booking.setUserId(1L);
        booking.setStatus(state);
        when(bookings.selectByIdForUpdate(1L)).thenReturn(booking);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4})
    void rejectionOnlyPendingOrHistoricalReconcile(int state) {
        stubBooking(state);
        assertThrows(BusinessException.class, () -> lifecycleService.reject(1L, 2L));
        verifyNoInteractions(rooms, audits);
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 3, 4, 5})
    void cancelOnlyPendingOrApproved(int state) {
        stubBooking(state);
        when(access.activeRoles(1L)).thenReturn(Set.of("CUSTOMER"));
        assertThrows(BusinessException.class, () -> lifecycleService.cancel(1L, 1L, "CUSTOMER", "Cancel request"));
        verifyNoInteractions(rooms, audits);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 1, 3, 4, 5})
    void checkoutRequiresExistingStay(int state) {
        when(stays.byBooking(1L)).thenReturn(null);
        assertThrows(BusinessException.class, () -> stayService.stayIdForBooking(1L));
        verifyNoInteractions(rooms, audits);
    }
}
