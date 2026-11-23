package com.johnny.hotel;

import com.johnny.hotel.support.WalletDevelopmentGuard;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

import java.sql.DriverManager;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Explicit dev-only retirement of historical wt_* rooms, retaining all business references. */
@EnabledIfSystemProperty(named = "hotel.wt.room.retire", matches = "true")
class WtRoomRetirementDevelopmentTest {
    private static final String NAMESPACE = "^wt_[0-9a-f]{16}_(standard|deluxe)$";

    @Test
    void disableOnlyIdleHistoricalFixtureRooms() throws Exception {
        var settings = WalletDevelopmentGuard.settings();
        try (var connection = DriverManager.getConnection(
                WalletDevelopmentGuard.url(), settings.get("DB_USERNAME"), settings.get("DB_PASSWORD"))) {
            connection.setAutoCommit(false);
            try {
                try (var identity = connection.createStatement();
                     var result = identity.executeQuery("SELECT DATABASE(), @@port")) {
                    assertTrue(result.next());
                    assertEquals("hotel_management", result.getString(1));
                    assertEquals(3306, result.getInt(2));
                }

                int disabled = 0;
                int retained = 0;
                int alreadyDisabled = 0;
                try (var select = connection.prepareStatement("""
                        SELECT room.id, room.status
                        FROM room room
                        JOIN room_type type ON type.id = room.room_type_id
                        WHERE type.type_name REGEXP ? AND type.status = 0
                        ORDER BY room.id FOR UPDATE
                        """)) {
                    select.setString(1, NAMESPACE);
                    try (var rooms = select.executeQuery()) {
                        while (rooms.next()) {
                            long id = rooms.getLong(1);
                            int status = rooms.getInt(2);
                            if (status == 0) {
                                alreadyDisabled++;
                                continue;
                            }
                            assertTrue(status == 1 || status == 3, "Unexpected fixture room status: " + id);
                            if (hasActiveUse(connection, id)) {
                                retained++;
                                continue;
                            }
                            try (var update = connection.prepareStatement(
                                    "UPDATE room SET status = 0 WHERE id = ? AND status = ?")) {
                                update.setLong(1, id);
                                update.setInt(2, status);
                                assertEquals(1, update.executeUpdate());
                                disabled++;
                            }
                        }
                    }
                }
                assertEquals(19, disabled + retained + alreadyDisabled,
                        "Fixture inventory changed; review before retirement");
                connection.commit();
                System.out.printf("wt_* rooms: disabled %d idle, retained %d with active use, %d already disabled.%n",
                        disabled, retained, alreadyDisabled);
            } catch (Throwable failure) {
                connection.rollback();
                throw failure;
            }
        }
    }

    private boolean hasActiveUse(java.sql.Connection connection, long roomId) throws Exception {
        String sql = """
                SELECT EXISTS(SELECT 1 FROM booking booking
                  WHERE booking.reserved_room_id = ? AND booking.status = 1
                    AND NOT EXISTS(SELECT 1 FROM stay stay WHERE stay.booking_id = booking.id))
                  OR EXISTS(SELECT 1 FROM stay_room_assignment assignment
                    WHERE assignment.room_id = ? AND assignment.end_time IS NULL)
                  OR EXISTS(SELECT 1 FROM room_work_order work_order
                    WHERE work_order.room_id = ? AND work_order.status = 0)
                  OR EXISTS(SELECT 1 FROM room_repair_task repair
                    WHERE repair.room_id = ? AND repair.status IN (0, 1))
                  OR EXISTS(SELECT 1 FROM room_turnover_task turnover
                    JOIN hotel_task task ON task.id = turnover.task_id
                    WHERE turnover.room_id = ? AND task.status IN (0, 1, 4))
                """;
        try (var check = connection.prepareStatement(sql)) {
            for (int index = 1; index <= 5; index++) {
                check.setLong(index, roomId);
            }
            try (var result = check.executeQuery()) {
                assertTrue(result.next());
                return result.getBoolean(1);
            }
        }
    }
}
