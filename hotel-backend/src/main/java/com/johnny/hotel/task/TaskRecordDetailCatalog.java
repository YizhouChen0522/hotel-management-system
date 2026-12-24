package com.johnny.hotel.task;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Strictly maps known system-generated TaskRecord (recordType, assignmentId, detail) combinations to stable codes.
 * User-entered notes (e.g. block reasons, completion notes with assignmentId != null) and unrecognized historical strings
 * always return null so the UI preserves original human text.
 */
public final class TaskRecordDetailCatalog {
    private static final Pattern CHILD_TASK = Pattern.compile("^Child task (\\d+)$");
    private static final Pattern MAINTENANCE_ROOM = Pattern.compile("^Room maintenance reported for room (\\d+)$");
    private static final Pattern CLEANING_ASSIGNMENT = Pattern.compile("^Room cleaning requested for assignment (\\d+)$");
    private static final Pattern ROOM_ID = Pattern.compile("^Room (\\d+)$");
    private static final Pattern GUEST_SERVICE_BOOKING = Pattern.compile("^Guest service requested for booking (\\d+)$");
    private static final Pattern REPAIR_ROOM = Pattern.compile("^Structural repair required for room (\\d+)$");
    private static final Pattern TODO_REF = Pattern.compile("^Todo (\\d+)$");

    public record StructuredDetail(String code, Map<String, Object> params) {}

    private TaskRecordDetailCatalog() {
    }

    public static StructuredDetail resolve(Integer recordType, Long assignmentId, String detail) {
        if (recordType == null || detail == null || detail.isBlank()) {
            return null;
        }
        String text = detail.trim();
        if (recordType == TaskRecordType.TASK_CREATED.getCode() && assignmentId == null) {
            if ("General task created".equals(text)) {
                return new StructuredDetail("TASK_CREATED_GENERAL", null);
            }
            if ("Turnover task created".equals(text)) {
                return new StructuredDetail("TASK_CREATED_TURNOVER", null);
            }
            Matcher m = MAINTENANCE_ROOM.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("TASK_CREATED_MAINTENANCE", Map.of("roomId", Long.parseLong(m.group(1))));
            }
            m = CLEANING_ASSIGNMENT.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("TASK_CREATED_CLEANING", Map.of("assignmentId", Long.parseLong(m.group(1))));
            }
            m = GUEST_SERVICE_BOOKING.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("TASK_CREATED_GUEST_SERVICE", Map.of("bookingId", Long.parseLong(m.group(1))));
            }
            m = REPAIR_ROOM.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("TASK_CREATED_REPAIR", Map.of("roomId", Long.parseLong(m.group(1))));
            }
        } else if (recordType == TaskRecordType.SUBTASK_CREATED.getCode() && assignmentId == null) {
            Matcher m = CHILD_TASK.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("SUBTASK_CREATED_CHILD", Map.of("taskId", Long.parseLong(m.group(1))));
            }
        } else if (recordType == TaskRecordType.CLEANING_REQUESTED.getCode() && assignmentId == null) {
            Matcher m = ROOM_ID.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("CLEANING_REQUESTED_ROOM", Map.of("roomId", Long.parseLong(m.group(1))));
            }
        } else if (recordType == TaskRecordType.TODO_CREATED.getCode()) {
            Matcher m = TODO_REF.matcher(text);
            if (m.matches()) {
                return new StructuredDetail("TODO_CREATED_REF", Map.of("todoId", Long.parseLong(m.group(1))));
            }
        } else if (recordType == TaskRecordType.TASK_COMPLETED.getCode() && assignmentId == null) {
            if ("All department branches confirmed".equals(text)) {
                return new StructuredDetail("TASK_COMPLETED_ALL_BRANCHES", null);
            }
            if ("Finance confirmed physical cash handover".equals(text)) {
                return new StructuredDetail("TASK_COMPLETED_CASH_HANDOVER", null);
            }
        }
        return null;
    }
}
