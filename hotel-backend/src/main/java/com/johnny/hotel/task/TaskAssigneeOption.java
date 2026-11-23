package com.johnny.hotel.task;

import lombok.Data;

@Data
public class TaskAssigneeOption {
    private Long userId;
    private String displayName;
    private String roleCodes;
}
