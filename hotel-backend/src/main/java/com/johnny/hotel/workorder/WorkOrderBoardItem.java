package com.johnny.hotel.workorder;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class WorkOrderBoardItem {
    private Long id;
    private Long taskId;
    private Long roomId;
    private String roomNumber;
    private String roomTypeName;
    private Integer roomStatus;
    private String damageType;
    private String description;
    private Integer severity;
    private Integer status;
    private Boolean blocksRoomRelease;
    private Integer taskStatus;
    private String assignees;
    private Long reportedBy;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
    private LocalDateTime resolvedTime;
    private LocalDateTime cancelledTime;
}
