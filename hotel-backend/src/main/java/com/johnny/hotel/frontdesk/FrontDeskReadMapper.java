package com.johnny.hotel.frontdesk;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.time.LocalDate;
import java.util.List;

@Mapper
public interface FrontDeskReadMapper {
    String RESERVATIONS = """
            SELECT b.id AS booking_id,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' ', booker.first_name, booker.last_name)), ''),
                            user.real_name, user.username, 'Guest') AS booker_name,
                   room_type.type_name AS room_type_name,
                   room.room_number AS reserved_room_number,
                   b.check_in_date, b.check_out_date, b.guest_count,
                   COALESCE(guests.registered_count, 0) AS registered_guest_count,
                   COALESCE(guests.primary_complete, 0) AS primary_identity_complete,
                   CASE
                     WHEN EXISTS (SELECT 1 FROM deposit_settlement settlement
                                  JOIN reservation_deposit_account account ON account.id = settlement.account_id
                                  WHERE account.booking_id = b.id AND settlement.kind = 'REFUND' AND settlement.status = 0)
                       THEN 'PENDING_REFUND'
                     WHEN EXISTS (SELECT 1 FROM deposit_refund refund
                                  JOIN reservation_deposit_account account ON account.id = refund.account_id
                                  WHERE account.booking_id = b.id AND refund.status = 0)
                       THEN 'PENDING_REFUND'
                     WHEN EXISTS (SELECT 1 FROM deposit_transfer transfer
                                  JOIN reservation_deposit_account account ON account.id = transfer.account_id
                                  WHERE account.booking_id = b.id)
                       THEN 'TRANSFERRED'
                     WHEN EXISTS (SELECT 1 FROM deposit_payment payment
                                  JOIN reservation_deposit_account account ON account.id = payment.account_id
                                  WHERE account.booking_id = b.id)
                       THEN 'RECEIVED'
                     ELSE 'NOT_RECEIVED'
                   END AS deposit_status,
                   b.total_price AS contract_price, b.create_time AS created_time, b.status
            FROM booking b
            LEFT JOIN guest_profile booker ON booker.id = b.booker_guest_profile_id
            LEFT JOIN sys_user user ON user.id = b.user_id
            JOIN room_type ON room_type.id = b.room_type_id
            LEFT JOIN room ON room.id = b.reserved_room_id
            LEFT JOIN (
                SELECT bg.booking_id, COUNT(*) AS registered_count,
                       MAX(CASE WHEN bg.guest_role = 0 AND NULLIF(TRIM(profile.first_name), '') IS NOT NULL
                                     AND NULLIF(TRIM(profile.last_name), '') IS NOT NULL
                                     AND NULLIF(TRIM(profile.nationality), '') IS NOT NULL
                                     AND NULLIF(TRIM(profile.document_type), '') IS NOT NULL
                                     AND NULLIF(TRIM(profile.document_number), '') IS NOT NULL
                                THEN 1 ELSE 0 END) AS primary_complete
                FROM booking_guest bg
                JOIN guest_profile profile ON profile.id = bg.guest_id
                GROUP BY bg.booking_id
            ) guests ON guests.booking_id = b.id
            """;

    String STAYS = """
            SELECT stay.id AS stay_id, stay.booking_id,
                   TRIM(CONCAT_WS(' ', guest.first_name, guest.last_name)) AS primary_guest,
                   room.room_number,
                   COALESCE(adjustment.new_end, booking.check_out_date) AS planned_checkout,
                   folio.balance_amount AS folio_balance, folio.status AS folio_status,
                   COALESCE(refunds.pending_count, 0) AS pending_refund_count
            FROM stay
            JOIN booking ON booking.id = stay.booking_id
            JOIN guest_profile guest ON guest.id = stay.primary_guest_id
            LEFT JOIN stay_room_assignment assignment ON assignment.stay_id = stay.id AND assignment.end_time IS NULL
            LEFT JOIN room ON room.id = assignment.room_id
            LEFT JOIN folio ON folio.stay_id = stay.id
            LEFT JOIN (
                SELECT latest.stay_id, current_adjustment.new_end
                FROM (SELECT stay_id, MAX(id) AS id FROM stay_adjustment GROUP BY stay_id) latest
                JOIN stay_adjustment current_adjustment ON current_adjustment.id = latest.id
            ) adjustment ON adjustment.stay_id = stay.id
            LEFT JOIN (
                SELECT folio_id, COUNT(*) AS pending_count FROM refund WHERE status = 0 GROUP BY folio_id
            ) refunds ON refunds.folio_id = folio.id
            """;

    @Select(RESERVATIONS + " WHERE b.status = 0 ORDER BY b.create_time DESC, b.id DESC LIMIT 12")
    List<FrontDeskViews.Reservation> pendingReservations();

    @Select(RESERVATIONS + " LEFT JOIN stay arrived ON arrived.booking_id = b.id "
            + "WHERE b.status IN (0, 1) AND b.check_in_date = #{date} AND arrived.id IS NULL "
            + "ORDER BY b.status DESC, b.create_time, b.id LIMIT 12")
    List<FrontDeskViews.Reservation> arrivals(LocalDate date);

    @Select(STAYS + " WHERE stay.status = 1 AND COALESCE(adjustment.new_end, booking.check_out_date) = #{date} "
            + "ORDER BY room.room_number, stay.id LIMIT 12")
    List<FrontDeskViews.Stay> departures(LocalDate date);

    @Select(STAYS + " WHERE stay.status = 1 ORDER BY stay.actual_check_in_time DESC, stay.id DESC LIMIT 12")
    List<FrontDeskViews.Stay> inHouse();

    @Select(STAYS + " WHERE stay.status = 1 AND COALESCE(adjustment.new_end, booking.check_out_date) < #{date} "
            + "ORDER BY planned_checkout, stay.id LIMIT 12")
    List<FrontDeskViews.Stay> overdueStays(LocalDate date);

    @Select("""
            SELECT COUNT(*) FROM stay stay
            JOIN booking booking ON booking.id = stay.booking_id
            LEFT JOIN (SELECT stay_id, MAX(id) AS id FROM stay_adjustment GROUP BY stay_id) latest
                   ON latest.stay_id = stay.id
            LEFT JOIN stay_adjustment adjustment ON adjustment.id = latest.id
            WHERE stay.status = 1 AND COALESCE(adjustment.new_end, booking.check_out_date) < #{date}
            """)
    long overdueStayCount(LocalDate date);

    @Select(STAYS + " WHERE stay.status = 1 AND (folio.balance_amount <> 0 OR COALESCE(refunds.pending_count, 0) > 0) "
            + "ORDER BY stay.actual_check_in_time DESC, stay.id DESC LIMIT 12")
    List<FrontDeskViews.Stay> financialAttention();

    @Select("SELECT COUNT(*) FROM booking WHERE status = 0")
    long pendingCount();

    @Select("""
            SELECT COUNT(*) FROM booking booking
            LEFT JOIN stay stay ON stay.booking_id = booking.id
            WHERE booking.status IN (0, 1) AND booking.check_in_date = #{date} AND stay.id IS NULL
            """)
    long arrivalCount(LocalDate date);

    @Select("SELECT COUNT(*) FROM stay_guest guest JOIN stay stay ON stay.id = guest.stay_id WHERE stay.status = 1")
    long inHouseGuestCount();

    @Select("""
            SELECT COUNT(*) FROM stay stay
            JOIN booking booking ON booking.id = stay.booking_id
            LEFT JOIN (SELECT stay_id, MAX(id) AS id FROM stay_adjustment GROUP BY stay_id) latest
                   ON latest.stay_id = stay.id
            LEFT JOIN stay_adjustment adjustment ON adjustment.id = latest.id
            WHERE stay.status = 1 AND COALESCE(adjustment.new_end, booking.check_out_date) = #{date}
            """)
    long departureCount(LocalDate date);

    @Select("""
            SELECT COUNT(*) FROM folio folio
            WHERE folio.closed_time IS NULL AND
                  (folio.balance_amount <> 0 OR EXISTS
                   (SELECT 1 FROM refund refund WHERE refund.folio_id = folio.id AND refund.status = 0))
            """)
    long outstandingFolioCount();

    @Select("""
            SELECT room.id AS room_id, room.room_number, room.room_type_id,
                   room_type.type_name AS room_type_name, room.floor, room.status AS room_status,
                   stay.id AS stay_id, stay.booking_id AS current_booking_id,
                   TRIM(CONCAT_WS(' ', primary_guest.first_name, primary_guest.last_name)) AS primary_guest,
                   COALESCE(adjustment.new_end, current_booking.check_out_date) AS planned_checkout,
                   upcoming.id AS upcoming_booking_id, upcoming.check_in_date AS next_arrival,
                   turnover.id AS turnover_id, task.status AS turnover_status,
                   inspection.status AS inspection_status,
                   COALESCE(orders.blocking_count, 0) AS blocking_work_order_count,
                   orders.blocking_id AS blocking_work_order_id,
                   orders.blocking_description AS blocking_work_order
            FROM room room
            JOIN room_type room_type ON room_type.id = room.room_type_id
            LEFT JOIN stay_room_assignment assignment ON assignment.room_id = room.id AND assignment.end_time IS NULL
            LEFT JOIN stay stay ON stay.id = assignment.stay_id AND stay.status = 1
            LEFT JOIN booking current_booking ON current_booking.id = stay.booking_id
            LEFT JOIN guest_profile primary_guest ON primary_guest.id = stay.primary_guest_id
            LEFT JOIN (SELECT stay_id, MAX(id) AS id FROM stay_adjustment GROUP BY stay_id) latest_adjustment
                   ON latest_adjustment.stay_id = stay.id
            LEFT JOIN stay_adjustment adjustment ON adjustment.id = latest_adjustment.id
            LEFT JOIN booking upcoming ON upcoming.id = (
                SELECT future.id FROM booking future
                LEFT JOIN stay arrived ON arrived.booking_id = future.id
                WHERE future.reserved_room_id = room.id AND future.status = 1
                  AND future.check_out_date > #{date} AND arrived.id IS NULL
                ORDER BY future.check_in_date, future.id LIMIT 1
            )
            LEFT JOIN room_turnover_task turnover ON turnover.id = (
                SELECT MAX(recent.id) FROM room_turnover_task recent WHERE recent.room_id = room.id
            )
            LEFT JOIN hotel_task task ON task.id = turnover.task_id
            LEFT JOIN housekeeping_inspection inspection ON inspection.id = (
                SELECT MAX(recent.id) FROM housekeeping_inspection recent
                WHERE recent.turnover_task_id = turnover.id
            )
            LEFT JOIN (
                SELECT room_id, COUNT(*) AS blocking_count, MAX(id) AS blocking_id,
                       LEFT(GROUP_CONCAT(description ORDER BY id DESC SEPARATOR '; '), 180) AS blocking_description
                FROM room_work_order
                WHERE status = 0 AND blocks_room_release = 1
                GROUP BY room_id
            ) orders ON orders.room_id = room.id
            ORDER BY room.floor, room.room_number, room.id
            """)
    List<FrontDeskViews.Room> rooms(@Param("date") LocalDate date);
}
