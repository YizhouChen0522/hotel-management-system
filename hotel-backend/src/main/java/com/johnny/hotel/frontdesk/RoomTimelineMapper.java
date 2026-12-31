package com.johnny.hotel.frontdesk;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface RoomTimelineMapper {
    String ROOM_FILTER = "<where>"
            + "<if test='roomId!=null'>r.id=#{roomId}</if>"
            + "<if test='roomNumber!=null'>AND r.room_number LIKE CONCAT('%',#{roomNumber},'%')</if>"
            + "<if test='roomTypeId!=null'>AND r.room_type_id=#{roomTypeId}</if>"
            + "</where>";

    @Select("<script>SELECT r.id AS room_id,r.room_number,r.room_type_id,"
            + "rt.type_name AS room_type_name,r.floor,r.status AS room_status "
            + "FROM room r JOIN room_type rt ON rt.id=r.room_type_id "
            + ROOM_FILTER + " ORDER BY r.room_number,r.id LIMIT #{offset},#{size}</script>")
    List<RoomTimelineViews.RoomRow> rooms(@Param("roomId") Long roomId,
                                          @Param("roomNumber") String roomNumber,
                                          @Param("roomTypeId") Long roomTypeId,
                                          @Param("offset") int offset,
                                          @Param("size") int size);

    @Select("<script>SELECT COUNT(*) FROM room r " + ROOM_FILTER + "</script>")
    long roomCount(@Param("roomId") Long roomId,
                   @Param("roomNumber") String roomNumber,
                   @Param("roomTypeId") Long roomTypeId);

    @Select("SELECT id,type_name AS name FROM room_type ORDER BY type_name,id")
    List<RoomTimelineViews.RoomType> roomTypes();

    @Select("<script>SELECT b.id AS booking_id,b.reserved_room_id AS room_id,"
            + "b.check_in_date,b.check_out_date FROM booking b "
            + "WHERE b.status=1 AND b.reserved_room_id IN "
            + "<foreach collection='roomIds' item='id' open='(' separator=',' close=')'>#{id}</foreach> "
            + "AND b.check_in_date &lt; #{end} AND b.check_out_date &gt; #{start} "
            + "AND NOT EXISTS(SELECT 1 FROM stay s WHERE s.booking_id=b.id) "
            + "ORDER BY b.check_in_date,b.id</script>")
    List<RoomTimelineViews.BookingRow> bookings(@Param("roomIds") List<Long> roomIds,
                                                @Param("start") LocalDate start,
                                                @Param("end") LocalDate end);

    @Select("<script>SELECT s.id AS stay_id,s.booking_id,a.room_id,a.start_time,a.end_time,"
            + "COALESCE((SELECT adjustment.new_end FROM stay_adjustment adjustment "
            + "WHERE adjustment.stay_id=s.id ORDER BY adjustment.id DESC LIMIT 1),"
            + "b.check_out_date) AS planned_checkout "
            + "FROM stay_room_assignment a JOIN stay s ON s.id=a.stay_id "
            + "JOIN booking b ON b.id=s.booking_id WHERE s.status IN (1,2) AND a.room_id IN "
            + "<foreach collection='roomIds' item='id' open='(' separator=',' close=')'>#{id}</foreach> "
            + "AND a.start_time &lt; #{endAt} "
            + "AND (a.end_time IS NULL OR a.end_time &gt; #{startAt}) "
            + "ORDER BY a.start_time,a.id</script>")
    List<RoomTimelineViews.StayRow> stays(@Param("roomIds") List<Long> roomIds,
                                          @Param("startAt") LocalDateTime startAt,
                                          @Param("endAt") LocalDateTime endAt);

    @Select("<script>SELECT id AS work_order_id,room_id,description FROM room_work_order "
            + "WHERE status=0 AND (affects_sellability=1 OR blocks_room_release=1) AND room_id IN "
            + "<foreach collection='roomIds' item='id' open='(' separator=',' close=')'>#{id}</foreach> "
            + "ORDER BY room_id,id</script>")
    List<RoomTimelineViews.WorkOrderRow> openWorkOrders(@Param("roomIds") List<Long> roomIds);

    @Select("SELECT COUNT(*) FROM booking b WHERE b.status=1 AND b.reserved_room_id IS NULL "
            + "AND (#{roomTypeId} IS NULL OR b.room_type_id=#{roomTypeId}) "
            + "AND b.check_in_date < #{end} AND b.check_out_date > #{start} "
            + "AND NOT EXISTS(SELECT 1 FROM stay s WHERE s.booking_id=b.id)")
    long unassignedBookings(@Param("start") LocalDate start,
                            @Param("end") LocalDate end,
                            @Param("roomTypeId") Long roomTypeId);
}
