package com.johnny.hotel.frontdesk;

import lombok.Data;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

import java.time.LocalDate;

@Mapper
public interface StaffSearchMapper {
    @Data
    class BookingRow {
        private Long id;
        private Integer status;
        private LocalDate checkInDate;
        private LocalDate checkOutDate;
    }

    @Data
    class StayRow {
        private Long id;
        private Long bookingId;
        private Integer status;
    }

    @Data
    class RoomRow {
        private Long id;
        private String roomNumber;
        private String roomTypeName;
        private Integer floor;
    }

    @Select("SELECT id,status,check_in_date,check_out_date FROM booking WHERE id=#{id}")
    BookingRow booking(Long id);

    @Select("SELECT id,booking_id,status FROM stay WHERE id=#{id}")
    StayRow stay(Long id);

    @Select("SELECT r.id,r.room_number,rt.type_name AS room_type_name,r.floor "
            + "FROM room r JOIN room_type rt ON rt.id=r.room_type_id "
            + "WHERE r.room_number=#{number}")
    RoomRow room(String number);
}
