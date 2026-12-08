package com.johnny.hotel.workforce;

import com.johnny.hotel.pagination.PageResult;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface EmployeeReadMapper {
    String BASE = """
        FROM sys_user u
        LEFT JOIN department d ON d.id = u.department_id
        WHERE (EXISTS (
            SELECT 1 FROM sys_user_role ur
            JOIN sys_role r ON r.id = ur.role_id
            WHERE ur.user_id = u.id
              AND r.role_code IN ('STAFF','MANAGER','OWNER','SUPER_ADMIN','HR_ADMIN','FINANCE')
        ) OR (u.status = 2 AND u.apply_role_code IN
            ('STAFF','MANAGER','OWNER','HR_ADMIN','FINANCE')))
        AND NOT EXISTS (
            SELECT 1 FROM sys_user_role ur
            JOIN sys_role r ON r.id = ur.role_id
            WHERE ur.user_id = u.id AND r.role_code = 'CUSTOMER'
        )
        """;

    String FILTERS = """
        <if test='status != null'>AND u.status = #{status}</if>
        <if test='role != null and role != ""'>
            AND (EXISTS (
                SELECT 1 FROM sys_user_role ur
                JOIN sys_role r ON r.id = ur.role_id
                WHERE ur.user_id = u.id AND r.role_code = #{role}
            ) OR (u.status = 2 AND u.apply_role_code = #{role}))
        </if>
        <if test='query != null and query != ""'>
            AND (u.username LIKE CONCAT('%',#{query},'%')
              OR u.real_name LIKE CONCAT('%',#{query},'%'))
        </if>
        """;

    @Select("<script>SELECT u.id,u.department_id,d.name AS department_name,u.username,u.real_name,u.status,u.create_time,u.update_time,"
        + "COALESCE((SELECT GROUP_CONCAT(r.role_code ORDER BY r.role_code SEPARATOR ', ') FROM sys_user_role ur JOIN sys_role r ON r.id=ur.role_id WHERE ur.user_id=u.id),u.apply_role_code) AS roles "
        + BASE + FILTERS + " ORDER BY u.id DESC LIMIT #{offset},#{size}</script>")
    List<EmployeeSummary> page(@Param("query") String query, @Param("status") Integer status,
        @Param("role") String role, @Param("offset") int offset, @Param("size") int size);

    @Select("<script>SELECT COUNT(*) " + BASE + FILTERS + "</script>")
    long count(@Param("query") String query, @Param("status") Integer status,
        @Param("role") String role);

    @Select("SELECT u.id,u.department_id,d.name AS department_name,u.username,u.real_name,u.status,u.create_time,u.update_time,"
        + "COALESCE((SELECT GROUP_CONCAT(r.role_code ORDER BY r.role_code SEPARATOR ', ') FROM sys_user_role ur JOIN sys_role r ON r.id=ur.role_id WHERE ur.user_id=u.id),u.apply_role_code) AS roles "
        + BASE + " AND u.id=#{id}")
    EmployeeSummary detail(Long id);
}
