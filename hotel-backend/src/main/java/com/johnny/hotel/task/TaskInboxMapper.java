package com.johnny.hotel.task;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface TaskInboxMapper {
    String FROM = """
            FROM hotel_task task
            LEFT JOIN room_work_order work_order ON work_order.task_id = task.id
            LEFT JOIN room_turnover_task turnover ON turnover.task_id = task.id
            LEFT JOIN room_repair_task repair ON repair.task_id = task.id
            LEFT JOIN room room ON room.id = COALESCE(work_order.room_id, turnover.room_id, repair.room_id)
            WHERE task.task_type IN (0, 1, 3, 4, 5, 6)
              <if test='status != null'>AND task.status = #{status}</if>
              <if test='type != null'>AND task.task_type = #{type}</if>
              <if test='targetRole != null'>AND (
                  task.target_role = #{targetRole}
                  OR EXISTS (SELECT 1 FROM task_eligible_role selected_role
                             WHERE selected_role.task_id=task.id
                               AND selected_role.role_code=#{targetRole}))</if>
              <if test='assigneeId != null'>AND EXISTS (
                  SELECT 1 FROM task_assignment selected
                  WHERE selected.task_id = task.id AND selected.is_current = 1
                    AND selected.assignee_user_id = #{assigneeId})</if>
              <if test='scope == "mine"'>AND EXISTS (
                  SELECT 1 FROM task_assignment mine
                  WHERE mine.task_id = task.id AND mine.is_current = 1
                    AND mine.assignee_user_id = #{actorId})</if>
              <if test='scope == "claimable"'>AND task.status = 0
                  AND task.assignment_mode = 0
                  AND task.task_type != 6
                  AND task.department_id IS NULL
                  AND NOT EXISTS (SELECT 1 FROM task_assignment current_assignment
                                  WHERE current_assignment.task_id = task.id AND current_assignment.is_current = 1)
                  AND (EXISTS (SELECT 1 FROM task_eligible_role eligible
                               WHERE eligible.task_id = task.id AND eligible.role_code IN
                               <foreach collection='roles' item='role' open='(' separator=',' close=')'>#{role}</foreach>)
                       OR (NOT EXISTS (SELECT 1 FROM task_eligible_role eligible
                                       WHERE eligible.task_id = task.id)
                           AND (task.target_role IS NULL OR task.target_role IN
                                <foreach collection='roles' item='role' open='(' separator=',' close=')'>#{role}</foreach>)))
              </if>
              <if test='query != null and query != ""'>AND (
                  CAST(task.id AS CHAR) LIKE CONCAT('%', #{query}, '%')
                  OR task.title LIKE CONCAT('%', #{query}, '%')
                  OR task.description LIKE CONCAT('%', #{query}, '%')
                  OR room.room_number LIKE CONCAT('%', #{query}, '%'))</if>
            """;

    @Select("<script>SELECT task.id, task.task_type, task.status, task.title, task.description, " +
            "task.target_role, COALESCE(work_order.severity, repair.priority) AS priority, " +
            "CASE WHEN task.task_type = 1 AND task.source_key LIKE 'CASH_TRANSFER:%' THEN 'CASHIER' " +
            "WHEN task.task_type = 1 THEN 'TASK' WHEN task.task_type = 3 THEN 'WORK_ORDER' " +
            "WHEN task.task_type IN (0, 4) THEN 'HOUSEKEEPING' " +
            "WHEN task.task_type = 5 THEN 'REPAIR' ELSE 'GUEST_SERVICE' END AS completion_route, " +
            "room.id AS room_id, room.room_number, " +
            "work_order.id AS work_order_id, turnover.id AS turnover_id, " +
            "task.create_time, task.update_time, " +
            "(task.department_id IS NULL AND COALESCE(task.department_root, 0) = 0) AS assignment_supported, " +
            "(SELECT todo.id FROM todo todo WHERE todo.task_id = task.id AND todo.user_id = #{actorId} " +
            "AND todo.is_active = 1 ORDER BY todo.id DESC LIMIT 1) AS my_todo_id, " +
            "(SELECT todo.status FROM todo todo WHERE todo.task_id = task.id AND todo.user_id = #{actorId} " +
            "AND todo.is_active = 1 ORDER BY todo.id DESC LIMIT 1) AS my_todo_status, " +
            "EXISTS(SELECT 1 FROM task_assignment mine WHERE mine.task_id = task.id " +
            "AND mine.is_current = 1 AND mine.assignee_user_id = #{actorId}) AS assigned_to_me, " +
            "(task.status = 0 AND task.assignment_mode = 0 AND task.department_id IS NULL " +
            "AND task.task_type != 6 AND NOT EXISTS(SELECT 1 FROM task_assignment current_assignment " +
            "WHERE current_assignment.task_id = task.id AND current_assignment.is_current = 1) " +
            "AND (EXISTS(SELECT 1 FROM task_eligible_role eligible WHERE eligible.task_id = task.id " +
            "AND eligible.role_code IN <foreach collection='roles' item='role' open='(' separator=',' close=')'>#{role}</foreach>) " +
            "OR (NOT EXISTS(SELECT 1 FROM task_eligible_role eligible WHERE eligible.task_id = task.id) " +
            "AND (task.target_role IS NULL OR task.target_role IN " +
            "<foreach collection='roles' item='role' open='(' separator=',' close=')'>#{role}</foreach>)))) AS claimable, " +
            "(SELECT GROUP_CONCAT(CONCAT(COALESCE(NULLIF(user.real_name, ''), user.username), ' #', user.id) " +
            "ORDER BY assignment.id SEPARATOR ', ') FROM task_assignment assignment " +
            "JOIN sys_user user ON user.id = assignment.assignee_user_id " +
            "WHERE assignment.task_id = task.id AND assignment.is_current = 1) AS assignees " +
            FROM + " ORDER BY task.id DESC LIMIT #{offset}, #{size}</script>")
    List<TaskInboxItem> page(@Param("scope") String scope, @Param("actorId") Long actorId,
                             @Param("roles") List<String> roles, @Param("status") Integer status,
                             @Param("type") Integer type, @Param("targetRole") String targetRole,
                             @Param("assigneeId") Long assigneeId,
                             @Param("query") String query, @Param("offset") int offset,
                             @Param("size") int size);

    @Select("<script>SELECT COUNT(*) " + FROM + "</script>")
    long count(@Param("scope") String scope, @Param("actorId") Long actorId,
               @Param("roles") List<String> roles, @Param("status") Integer status,
               @Param("type") Integer type, @Param("targetRole") String targetRole,
               @Param("assigneeId") Long assigneeId,
               @Param("query") String query);

    @Select("""
            SELECT task.id task_id,
                   COALESCE(work_order.room_id,turnover.room_id,repair.room_id) room_id,
                   room.room_number,work_order.id work_order_id,turnover.id turnover_id
            FROM hotel_task task
            LEFT JOIN room_work_order work_order ON work_order.task_id=task.id
            LEFT JOIN room_turnover_task turnover ON turnover.task_id=task.id
            LEFT JOIN room_repair_task repair ON repair.task_id=task.id
            LEFT JOIN room room ON room.id=COALESCE(work_order.room_id,turnover.room_id,repair.room_id)
            WHERE task.id=#{id}
            """)
    TaskContext context(Long id);

    @Select("SELECT * FROM todo WHERE task_id=#{taskId} AND user_id=#{actorId} AND is_active=1 ORDER BY id DESC LIMIT 1")
    Todo myTodo(@Param("taskId") Long taskId, @Param("actorId") Long actorId);

    @Select("""
            SELECT user.id AS user_id,
                   COALESCE(NULLIF(user.real_name, ''), user.username) AS display_name,
                   GROUP_CONCAT(DISTINCT role.role_code ORDER BY role.role_code SEPARATOR ', ') AS role_codes
            FROM hotel_task task
            JOIN sys_user user ON user.status = 1
            JOIN sys_user_role user_role ON user_role.user_id = user.id
            JOIN sys_role role ON role.id = user_role.role_id
            WHERE task.id = #{taskId}
              AND role.role_code IN ('STAFF', 'FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN')
              AND NOT EXISTS (
                  SELECT 1 FROM sys_user_role excluded_user_role
                  JOIN sys_role excluded_role ON excluded_role.id = excluded_user_role.role_id
                  WHERE excluded_user_role.user_id = user.id
                    AND excluded_role.role_code IN ('CUSTOMER', 'HR_ADMIN'))
              AND (#{query} IS NULL OR user.username LIKE CONCAT('%', #{query}, '%')
                   OR user.real_name LIKE CONCAT('%', #{query}, '%'))
              AND (
                EXISTS (SELECT 1 FROM task_eligible_role eligible
                        WHERE eligible.task_id = task.id AND BINARY eligible.role_code = BINARY role.role_code)
                OR (NOT EXISTS (SELECT 1 FROM task_eligible_role eligible
                                WHERE eligible.task_id = task.id)
                    AND (task.target_role IS NULL AND role.role_code != 'FINANCE'
                         OR BINARY role.role_code = BINARY task.target_role
                         OR role.role_code IN ('OWNER', 'SUPER_ADMIN'))))
            GROUP BY user.id, user.real_name, user.username
            ORDER BY display_name, user.id
            LIMIT 30
            """)
    List<TaskAssigneeOption> assignees(@Param("taskId") Long taskId,
                                       @Param("query") String query);
}
