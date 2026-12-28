package com.johnny.hotel.frontdesk;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class StaffSearchService {
    private final StaffSearchMapper mapper;
    private final GuestAccess access;

    public record Match(
            String type,
            Long id,
            String title,
            String detail,
            String path,
            LocalDate checkInDate,
            LocalDate checkOutDate,
            Long bookingId,
            String roomNumber,
            String roomTypeName,
            Integer floor
    ) {}

    @Transactional(readOnly = true)
    public Match exact(Long actor, String requestedType, String requestedValue) {
        access.employee(actor);
        if (requestedType == null || requestedValue == null) {
            throw BusinessException.coded("REQUEST_INVALID", "Search type and value are required");
        }
        String type = requestedType.trim().toUpperCase(Locale.ROOT);
        String value = requestedValue.trim();
        if (value.isEmpty() || value.length() > 50) {
            throw BusinessException.coded("REQUEST_INVALID", "Search value must contain 1 to 50 characters");
        }
        return switch (type) {
            case "BOOKING" -> booking(positiveId(value));
            case "STAY" -> stay(positiveId(value));
            case "ROOM" -> room(value);
            default -> throw BusinessException.coded("REQUEST_INVALID", "Unsupported search type");
        };
    }

    private Long positiveId(String value) {
        if (!value.matches("[1-9][0-9]{0,18}")) {
            throw BusinessException.coded("REQUEST_INVALID", "Booking and Stay require a positive numeric ID");
        }
        try {
            return Long.valueOf(value);
        } catch (NumberFormatException error) {
            throw BusinessException.coded("REQUEST_INVALID", "Search ID is too large");
        }
    }

    private Match booking(Long id) {
        var row = mapper.booking(id);
        return row == null ? null : new Match(
                "BOOKING",
                id,
                "#" + id,
                row.getCheckInDate() + " -> " + row.getCheckOutDate(),
                "/reservations/" + id,
                row.getCheckInDate(),
                row.getCheckOutDate(),
                id,
                null,
                null,
                null
        );
    }

    private Match stay(Long id) {
        var row = mapper.stay(id);
        return row == null ? null : new Match(
                "STAY",
                id,
                "#" + id,
                "#" + row.getBookingId(),
                "/stays/" + id,
                null,
                null,
                row.getBookingId(),
                null,
                null,
                null
        );
    }

    private Match room(String number) {
        var row = mapper.room(number);
        return row == null ? null : new Match(
                "ROOM",
                row.getId(),
                row.getRoomNumber(),
                row.getRoomTypeName(),
                "/rooms?roomId=" + row.getId(),
                null,
                null,
                null,
                row.getRoomNumber(),
                row.getRoomTypeName(),
                row.getFloor()
        );
    }
}
