package com.johnny.hotel.frontdesk;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class FrontDeskViews {
    private FrontDeskViews() {}

    public record Summary(long pendingReservations, long todayArrivals, long todayDepartures,
                          long inHouseGuests, long housekeepingRooms, long blockedRooms,
                          long outstandingFolios, long overdueStays) {}

    public record Dashboard(HotelTimeContextService.View time, Summary summary,
                            List<Reservation> pendingReservations, List<Reservation> arrivals,
                            List<Stay> departures, List<Stay> inHouse,
                            List<Room> operationalAttention, List<Stay> financialAttention,
                            List<Stay> overdueStays) {}

    public record RoomBoard(HotelTimeContextService.View time, List<Room> rooms) {}

    @Data
    public static class Reservation {
        private Long bookingId;
        private String bookerName;
        private String roomTypeName;
        private String reservedRoomNumber;
        private LocalDate checkInDate;
        private LocalDate checkOutDate;
        private Integer guestCount;
        private Integer registeredGuestCount;
        private Boolean primaryIdentityComplete;
        private String depositStatus;
        private BigDecimal contractPrice;
        private LocalDateTime createdTime;
        private Integer status;
    }

    @Data
    public static class Stay {
        private Long stayId;
        private Long bookingId;
        private String primaryGuest;
        private String roomNumber;
        private LocalDate plannedCheckout;
        private BigDecimal folioBalance;
        private Integer folioStatus;
        private Integer pendingRefundCount;
        private String checkoutAttention;
        private String checkoutAttentionCode;
    }

    @Data
    public static class Room {
        private Long roomId;
        private String roomNumber;
        private Long roomTypeId;
        private String roomTypeName;
        private Integer floor;
        private Integer roomStatus;
        private Long stayId;
        private Long currentBookingId;
        private String primaryGuest;
        private LocalDate plannedCheckout;
        private Long upcomingBookingId;
        private LocalDate nextArrival;
        private Long turnoverId;
        private Integer turnoverStatus;
        private Integer inspectionStatus;
        private Integer blockingWorkOrderCount;
        private Long blockingWorkOrderId;
        private String blockingWorkOrder;
    }
}
