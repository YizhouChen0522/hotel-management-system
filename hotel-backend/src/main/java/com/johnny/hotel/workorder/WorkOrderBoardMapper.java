package com.johnny.hotel.workorder;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface WorkOrderBoardMapper {
    String COLUMNS = """
            SELECT work_order.id, work_order.task_id, work_order.room_id,
                   room.room_number, room_type.type_name AS room_type_name,
                   room.status AS room_status, work_order.damage_type,
                   work_order.description, work_order.severity, work_order.status,
                   work_order.blocks_room_release, task.status AS task_status,
                   work_order.reported_by, work_order.create_time,
                   GREATEST(work_order.update_time, task.update_time) AS update_time,
                   work_order.resolved_time, work_order.cancelled_time,
                   (SELECT GROUP_CONCAT(
                       CONCAT(COALESCE(NULLIF(assignee.real_name, ''), assignee.username), ' #', assignee.id)
                       ORDER BY assignment.id SEPARATOR ', ')
                    FROM task_assignment assignment
                    JOIN sys_user assignee ON assignee.id = assignment.assignee_user_id
                    WHERE assignment.task_id = task.id AND assignment.is_current = 1) AS assignees
            """;
    String FILTER = """
            FROM room_work_order work_order
            JOIN room room ON room.id = work_order.room_id
            JOIN room_type room_type ON room_type.id = room.room_type_id
            JOIN hotel_task task ON task.id = work_order.task_id
            <where>
              <if test='status != null'>work_order.status = #{status}</if>
              <if test='roomId != null'>AND work_order.room_id = #{roomId}</if>
              <if test='severity != null'>AND work_order.severity = #{severity}</if>
              <if test='assigneeId != null'>AND EXISTS (
                SELECT 1 FROM task_assignment selected
                WHERE selected.task_id = work_order.task_id
                  AND selected.is_current = 1
                  AND selected.assignee_user_id = #{assigneeId}
              )</if>
              <if test='query != null and query != ""'>AND (
                CAST(work_order.id AS CHAR) LIKE CONCAT('%', #{query}, '%')
                OR room.room_number LIKE CONCAT('%', #{query}, '%')
                OR work_order.damage_type LIKE CONCAT('%', #{query}, '%')
                OR work_order.description LIKE CONCAT('%', #{query}, '%')
              )</if>
            </where>
            """;

    @Select("<script>" + COLUMNS + FILTER +
            " ORDER BY work_order.id DESC LIMIT #{offset}, #{size}</script>")
    List<WorkOrderBoardItem> page(@Param("status") Integer status,
                                  @Param("roomId") Long roomId,
                                  @Param("severity") Integer severity,
                                  @Param("assigneeId") Long assigneeId,
                                  @Param("query") String query,
                                  @Param("offset") int offset,
                                  @Param("size") int size);

    @Select("<script>SELECT COUNT(*) " + FILTER + "</script>")
    long count(@Param("status") Integer status,
               @Param("roomId") Long roomId,
               @Param("severity") Integer severity,
               @Param("assigneeId") Long assigneeId,
               @Param("query") String query);

    @Select(COLUMNS + " FROM room_work_order work_order " +
            "JOIN room room ON room.id = work_order.room_id " +
            "JOIN room_type room_type ON room_type.id = room.room_type_id " +
            "JOIN hotel_task task ON task.id = work_order.task_id " +
            "WHERE work_order.id = #{id}")
    WorkOrderBoardItem get(Long id);
}
