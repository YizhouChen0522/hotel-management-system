package com.johnny.hotel;

import com.johnny.hotel.entity.Room;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.inspection.InspectionMapper;
import com.johnny.hotel.mapper.RoomMapper;
import com.johnny.hotel.mapper.RoomTypeMapper;
import com.johnny.hotel.service.impl.RoomServiceImpl;
import com.johnny.hotel.workorder.RoomWorkOrderMapper;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.sql.Connection;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RoomReleaseEligibilityTest {
    private final RoomMapper rooms = mock(RoomMapper.class);
    private final RoomWorkOrderMapper orders = mock(RoomWorkOrderMapper.class);
    private final InspectionMapper inspections = mock(InspectionMapper.class);
    private final RoomServiceImpl service = new RoomServiceImpl(
            rooms, mock(RoomTypeMapper.class), orders, inspections);

    @Test
    void blockingWorkOrderIsExplainedBeforeRelease() {
        Room room = maintenanceRoom();
        when(rooms.selectById(42L)).thenReturn(room);
        when(orders.hasOpenBlockingOrder(42L)).thenReturn(true);

        var eligibility = service.releaseEligibility(42L);

        assertFalse(eligibility.allowed());
        assertEquals("Complete or cancel the blocking WorkOrder first", eligibility.reason());
    }

    @Test
    void pendingInspectionIsExplainedBeforeRelease() {
        when(rooms.selectById(42L)).thenReturn(maintenanceRoom());
        when(inspections.hasUninspectedTurnover(42L)).thenReturn(true);

        var eligibility = service.releaseEligibility(42L);

        assertFalse(eligibility.allowed());
        assertEquals("Complete cleaning and inspection before release", eligibility.reason());
    }

    @Test
    void passedInspectionWithoutBlockersAllowsRelease() {
        when(rooms.selectById(42L)).thenReturn(maintenanceRoom());
        when(inspections.latestStatus(42L)).thenReturn(1);

        assertTrue(service.releaseEligibility(42L).allowed());
    }

    @Test
    void writeRechecksTheSameBlockerUnderRoomLock() {
        when(rooms.selectByIdForUpdate(42L)).thenReturn(maintenanceRoom());
        when(orders.hasOpenBlockingOrder(42L)).thenReturn(true);
        TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(Connection.TRANSACTION_READ_COMMITTED);
        try {
            BusinessException error = assertThrows(BusinessException.class,
                    () -> service.setRoomAvailable(42L));
            assertEquals("Complete or cancel the blocking WorkOrder first", error.getMessage());
            verify(rooms, never()).transitionStatus(42L, 3, 1);
        } finally {
            TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(null);
        }
    }

    private Room maintenanceRoom() {
        Room room = new Room();
        room.setId(42L);
        room.setStatus(3);
        return room;
    }
}
