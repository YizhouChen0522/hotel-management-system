package com.johnny.hotel.workforce;

import java.time.LocalDateTime;
import lombok.Data;

@Data
public class EmployeeSummary {
    private Long id;
    private Long departmentId;
    private String departmentName;
    private String username;
    private String realName;
    private String roles;
    private Integer status;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}
