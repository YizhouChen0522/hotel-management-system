package com.johnny.hotel.frontdesk;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class RoomTimelineViews {
    private RoomTimelineViews() {}

    public record Timeline(HotelTimeContextService.View time,
                           LocalDate startDate,
                           int days,
                           int page,
                           int pageSize,
                           long totalRooms,
                           long unassignedBookings,
                           List<RoomType> roomTypes,
                           List<Room> rooms) {}

    public record RoomType(Long id, String name) {}

    public record Room(Long roomId, String roomNumber, Long roomTypeId,
                       String roomTypeName, Integer floor, Integer roomStatus,
                       List<Day> dates) {}

    public record Day(LocalDate date, List<Event> events) {}

    public record Event(String type, String label, Long bookingId,
                        Long stayId, Long workOrderId) {}

    @Data
    public static class RoomRow {
        private Long roomId;
        private String roomNumber;
        private Long roomTypeId;
        private String roomTypeName;
        private Integer floor;
        private Integer roomStatus;
    }

    @Data
    public static class BookingRow {
        private Long bookingId;
        private Long roomId;
        private LocalDate checkInDate;
        private LocalDate checkOutDate;
    }

    @Data
    public static class StayRow {
        private Long stayId;
        private Long bookingId;
        private Long roomId;
        private LocalDateTime startTime;
        private LocalDateTime endTime;
        private LocalDate plannedCheckout;
    }

    @Data
    public static class WorkOrderRow {
        private Long workOrderId;
        private Long roomId;
        private String description;
    }
}
