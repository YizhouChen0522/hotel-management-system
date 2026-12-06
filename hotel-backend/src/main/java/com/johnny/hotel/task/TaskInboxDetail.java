package com.johnny.hotel.task;

import java.time.LocalDateTime;

public record TaskInboxDetail(TaskView view, TaskContext context, Todo myTodo,
                              String blockReason, Long blockedBy,
                              LocalDateTime blockedAt) {}
