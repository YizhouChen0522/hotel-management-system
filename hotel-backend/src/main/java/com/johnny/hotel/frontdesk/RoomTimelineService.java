package com.johnny.hotel.frontdesk;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class RoomTimelineService {
    private static final int DEFAULT_DAYS = 14;
    private static final int PAGE_SIZE = 50;

    private final RoomTimelineMapper mapper;
    private final HotelTimeContextService timeContext;
    private final GuestAccess access;

    @Transactional(readOnly = true)
    public RoomTimelineViews.Timeline read(Long actor, LocalDate requestedStart,
                                           Integer requestedDays, String roomNumber,
                                           Long roomTypeId, Integer requestedPage) {
        return read(actor, requestedStart, requestedDays, null, roomNumber, roomTypeId, requestedPage);
    }

    @Transactional(readOnly = true)
    public RoomTimelineViews.Timeline read(Long actor, LocalDate requestedStart,
                                           Integer requestedDays, Long roomId,
                                           String roomNumber, Long roomTypeId, Integer requestedPage) {
        access.employee(actor);
        var time = timeContext.current();
        LocalDate start = requestedStart == null ? time.businessDate() : requestedStart;
        int days = requestedDays == null ? DEFAULT_DAYS : requestedDays;
        int page = requestedPage == null ? 1 : requestedPage;
        if (days < 1 || days > 31 || page < 1 || page > 10000
                || start.isBefore(time.businessDate().minusDays(31))
                || start.isAfter(time.businessDate().plusDays(365))) {
            throw new BusinessException("Timeline range is outside the permitted window");
        }
        if (roomId != null && roomId <= 0) {
            throw new BusinessException("Invalid room filter");
        }
        String search = roomId != null || roomNumber == null || roomNumber.isBlank() ? null : roomNumber.trim();
        if (search != null && search.length() > 50) {
            throw new BusinessException("Room number search is too long");
        }
        LocalDate end = start.plusDays(days);
        List<RoomTimelineViews.RoomRow> selected = mapper.rooms(
                roomId, search, roomTypeId, (page - 1) * PAGE_SIZE, PAGE_SIZE);
        long total = mapper.roomCount(roomId, search, roomTypeId);
        long unassigned = mapper.unassignedBookings(start, end, roomTypeId);
        var roomTypes = mapper.roomTypes();
        if (selected.isEmpty()) {
            return new RoomTimelineViews.Timeline(time, start, days, page, PAGE_SIZE,
                    total, unassigned, roomTypes, List.of());
        }

        List<Long> ids = selected.stream().map(RoomTimelineViews.RoomRow::getRoomId).toList();
        Map<Long, Map<LocalDate, List<RoomTimelineViews.Event>>> events = new HashMap<>();
        for (RoomTimelineViews.BookingRow booking : mapper.bookings(ids, start, end)) {
            add(events, booking.getRoomId(), booking.getCheckInDate(), booking.getCheckOutDate(),
                    start, end, new RoomTimelineViews.Event("BOOKING",
                            "已确认 Booking #" + booking.getBookingId(), booking.getBookingId(), null, null));
        }
        for (RoomTimelineViews.StayRow stay : mapper.stays(ids, start.atStartOfDay(), end.atStartOfDay())) {
            LocalDate segmentEnd = stay.getEndTime() == null
                    ? later(stay.getPlannedCheckout(), time.hotelDate().plusDays(1))
                    : exclusiveDay(stay.getEndTime());
            add(events, stay.getRoomId(), stay.getStartTime().toLocalDate(), segmentEnd,
                    start, end, new RoomTimelineViews.Event("STAY",
                            "实际入住 Stay #" + stay.getStayId(), stay.getBookingId(), stay.getStayId(), null));
        }
        LocalDate currentStart = later(start, time.hotelDate());
        for (RoomTimelineViews.WorkOrderRow order : mapper.openWorkOrders(ids)) {
            add(events, order.getRoomId(), currentStart, end, start, end,
                    new RoomTimelineViews.Event("WORK_ORDER",
                            "当前阻断工单 #" + order.getWorkOrderId(), null, null, order.getWorkOrderId()));
        }
        List<RoomTimelineViews.Room> rooms = selected.stream().map(room -> {
            if (room.getRoomStatus() == 0 || room.getRoomStatus() == 3) {
                String label = room.getRoomStatus() == 0 ? "当前停用 · 结束未知" : "当前维修 · 结束未知";
                add(events, room.getRoomId(), currentStart, end, start, end,
                        new RoomTimelineViews.Event("UNAVAILABLE", label, null, null, null));
            }
            Map<LocalDate, List<RoomTimelineViews.Event>> byDate = events.getOrDefault(room.getRoomId(), Map.of());
            List<RoomTimelineViews.Day> dates = new ArrayList<>(days);
            for (int offset = 0; offset < days; offset++) {
                LocalDate date = start.plusDays(offset);
                dates.add(new RoomTimelineViews.Day(date,
                        List.copyOf(byDate.getOrDefault(date, List.of()))));
            }
            return new RoomTimelineViews.Room(room.getRoomId(), room.getRoomNumber(),
                    room.getRoomTypeId(), room.getRoomTypeName(), room.getFloor(),
                    room.getRoomStatus(), dates);
        }).toList();
        return new RoomTimelineViews.Timeline(time, start, days, page, PAGE_SIZE,
                total, unassigned, roomTypes, rooms);
    }

    private LocalDate exclusiveDay(LocalDateTime endTime) {
        return endTime.toLocalTime().equals(LocalTime.MIDNIGHT)
                ? endTime.toLocalDate() : endTime.toLocalDate().plusDays(1);
    }

    private LocalDate later(LocalDate first, LocalDate second) {
        return first.isAfter(second) ? first : second;
    }

    private void add(Map<Long, Map<LocalDate, List<RoomTimelineViews.Event>>> events,
                     Long roomId, LocalDate from, LocalDate until,
                     LocalDate start, LocalDate end, RoomTimelineViews.Event event) {
        LocalDate date = later(from, start);
        LocalDate stop = until.isBefore(end) ? until : end;
        while (date.isBefore(stop)) {
            events.computeIfAbsent(roomId, unused -> new HashMap<>())
                    .computeIfAbsent(date, unused -> new ArrayList<>()).add(event);
            date = date.plusDays(1);
        }
    }
}
