package com.johnny.hotel.task;

public record TaskContext(Long taskId, Long roomId, String roomNumber,
                          Long workOrderId, Long turnoverId) {}
