package com.johnny.hotel.task;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class TaskInboxItem {
    private Long id;
    private Integer taskType;
    private Integer status;
    private String title;
    private String description;
    private String targetRole;
    private Integer priority;
    private String completionRoute;
    private Long roomId;
    private String roomNumber;
    private Long workOrderId;
    private Long turnoverId;
    private String assignees;
    private Boolean assignedToMe;
    private Boolean claimable;
    private Boolean assignmentSupported;
    private Long myTodoId;
    private Integer myTodoStatus;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}
