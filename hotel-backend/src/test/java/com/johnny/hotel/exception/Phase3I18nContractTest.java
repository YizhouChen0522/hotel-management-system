package com.johnny.hotel.exception;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import com.johnny.hotel.common.Result;
import com.johnny.hotel.settlement.SettlementBatch;
import com.johnny.hotel.settlement.SettlementItem;
import com.johnny.hotel.settlement.SettlementReasonCatalog;
import com.johnny.hotel.settlement.SettlementReconciliationAttempt;
import com.johnny.hotel.task.TaskRecord;
import com.johnny.hotel.task.TaskRecordType;
import com.johnny.hotel.vo.RoomReleaseEligibility;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class Phase3I18nContractTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void businessExceptionPreservesCompatibilityAndSanitizesParams() {
        var legacy = new BusinessException("Only pending or approved reservations can be cancelled");
        var legacyResponse = handler.handleBusinessException(legacy);
        assertEquals(400, legacyResponse.getStatusCode().value());
        assertNotNull(legacyResponse.getBody());
        assertEquals("BOOKING_CANCELLATION_STATE", legacyResponse.getBody().getErrorCode());
        assertEquals("Only pending or approved reservations can be cancelled", legacyResponse.getBody().getMessage());
        assertNull(legacyResponse.getBody().getErrorParams());

        var unsafeObject = new Object();
        var coded = new BusinessException(
                400,
                "BOOKING_GUEST_CAPACITY_EXCEEDED",
                "Guest count exceeds room type capacity",
                Map.of("maxGuests", 2, "date", LocalDate.of(2026, 12, 25), "unsafe", unsafeObject)
        );
        var codedResponse = handler.handleBusinessException(coded);
        assertEquals(400, codedResponse.getStatusCode().value());
        assertNotNull(codedResponse.getBody());
        assertEquals("BOOKING_GUEST_CAPACITY_EXCEEDED", codedResponse.getBody().getErrorCode());
        assertEquals(2, codedResponse.getBody().getErrorParams().get("maxGuests"));
        assertEquals("2026-12-25", codedResponse.getBody().getErrorParams().get("date"));
        assertFalse(codedResponse.getBody().getErrorParams().containsKey("unsafe"));
    }

    @Test
    void customer404PreservesStatusAndErrorCode() {
        var ex = new BusinessException(404, "BOOKING_NOT_FOUND", "Booking not found");
        var response = handler.handleBusinessException(ex);
        assertEquals(404, response.getStatusCode().value());
        assertNotNull(response.getBody());
        assertEquals(404, response.getBody().getCode());
        assertEquals("BOOKING_NOT_FOUND", response.getBody().getErrorCode());
        assertEquals("Booking not found", response.getBody().getMessage());
    }

    @Test
    void validationErrorExposesSafeFieldWithoutRejectedValue() {
        var bindingResult = new BeanPropertyBindingResult(new Object(), "loginRequest");
        bindingResult.addError(new FieldError(
                "loginRequest", "password", "SuperSecret123!", false,
                new String[]{"NotBlank.loginRequest.password", "NotBlank"},
                null, "Password is required"
        ));
        var ex = new MethodArgumentNotValidException(null, bindingResult);
        Result<Void> result = handler.handleValidationException(ex);
        assertEquals(400, result.getCode());
        assertEquals("VALIDATION_FIELD_REQUIRED", result.getErrorCode());
        assertEquals("password", result.getErrorParams().get("field"));
        assertFalse(result.getErrorParams().toString().contains("SuperSecret123!"));
    }

    @Test
    void globalHandlersReturnStableErrorCodes() {
        assertEquals("AUTH_FORBIDDEN", handler.handleAccessDeniedException(new AccessDeniedException("denied")).getErrorCode());
        assertEquals("DATA_CONFLICT", handler.handleDatabase(new DataIntegrityViolationException("dup")).getErrorCode());
        assertEquals("INTERNAL_SERVER_ERROR", handler.handleException(new RuntimeException("boom")).getErrorCode());
        assertEquals("RESOURCE_NOT_FOUND", handler.handleMissingResource(new RuntimeException("missing")).getErrorCode());
    }

    @Test
    void settlementReasonsMapKnownSystemStringsAndPreserveUnknownText() {
        assertEquals("SOURCE_EVENT_MISSING", SettlementReasonCatalog.codeFor("Source money event is missing"));
        assertEquals("BATCH_TOTALS_MISMATCH", SettlementReasonCatalog.codeFor("Batch totals mismatch"));
        assertNull(SettlementReasonCatalog.codeFor("Stripe gateway timeout: custom error"));
        assertNull(SettlementReasonCatalog.codeFor("Operator note: waiting for bank"));

        var batch = SettlementBatch.builder().exceptionReason("Gross amount mismatch").build();
        assertEquals("GROSS_AMOUNT_MISMATCH", batch.getExceptionReasonCode());
        var item = SettlementItem.builder().exceptionReason("Currency mismatch").build();
        assertEquals("CURRENCY_MISMATCH", item.getExceptionReasonCode());
        var attempt = SettlementReconciliationAttempt.builder().exceptionReason("Custom provider detail").build();
        assertNull(attempt.getExceptionReasonCode());
    }

    @Test
    void taskRecordsDistinguishSystemTemplatesFromHumanNotes() {
        var systemCreated = TaskRecord.builder()
                .recordType(TaskRecordType.TASK_CREATED.getCode())
                .detail("Room maintenance reported for room 105")
                .build();
        assertEquals("TASK_CREATED_MAINTENANCE", systemCreated.getDetailCode());
        assertEquals(105L, systemCreated.getDetailParams().get("roomId"));

        var subtask = TaskRecord.builder()
                .recordType(TaskRecordType.SUBTASK_CREATED.getCode())
                .detail("Child task 88")
                .build();
        assertEquals("SUBTASK_CREATED_CHILD", subtask.getDetailCode());
        assertEquals(88L, subtask.getDetailParams().get("taskId"));

        // Human block note must never be treated as a system template even if it matches a template string
        var humanBlocked = TaskRecord.builder()
                .recordType(TaskRecordType.TODO_BLOCKED.getCode())
                .detail("General task created")
                .build();
        assertNull(humanBlocked.getDetailCode());
        assertNull(humanBlocked.getDetailParams());

        // Employee completion note (assignmentId != null) must never be misclassified as a system TASK_COMPLETED template
        var humanCompleted = TaskRecord.builder()
                .recordType(TaskRecordType.TASK_COMPLETED.getCode())
                .assignmentId(99L)
                .detail("All department branches confirmed")
                .build();
        assertNull(humanCompleted.getDetailCode());

        // System TASK_COMPLETED (assignmentId == null) maps reliably
        var systemCompleted = TaskRecord.builder()
                .recordType(TaskRecordType.TASK_COMPLETED.getCode())
                .assignmentId(null)
                .detail("All department branches confirmed")
                .build();
        assertEquals("TASK_COMPLETED_ALL_BRANCHES", systemCompleted.getDetailCode());

        // TODO_CREATED parameterized template maps reliably
        var todoCreated = TaskRecord.builder()
                .recordType(TaskRecordType.TODO_CREATED.getCode())
                .assignmentId(50L)
                .detail("Todo 575")
                .build();
        assertEquals("TODO_CREATED_REF", todoCreated.getDetailCode());
        assertEquals(575L, todoCreated.getDetailParams().get("todoId"));

        // Simulated persistence reload (rebuilding entity from raw DB columns) preserves exact Code and Params
        var reloadedTask = new TaskRecord(1L, 10L, null, 2L,
                TaskRecordType.TASK_CREATED.getCode(), "Guest service requested for booking 321", null);
        assertEquals("TASK_CREATED_GUEST_SERVICE", reloadedTask.getDetailCode());
        assertEquals(321L, reloadedTask.getDetailParams().get("bookingId"));
        assertEquals("Guest service requested for booking 321", reloadedTask.getDetail());

        var reloadedBatch = new SettlementBatch();
        reloadedBatch.setExceptionReason("Item net amount mismatch");
        assertEquals("ITEM_NET_AMOUNT_MISMATCH", reloadedBatch.getExceptionReasonCode());
        assertEquals("Item net amount mismatch", reloadedBatch.getExceptionReason());

        // Unrecognized historical note stays raw
        var unknownHistorical = TaskRecord.builder()
                .recordType(TaskRecordType.TASK_CREATED.getCode())
                .detail("Guest asked for extra pillows")
                .build();
        assertNull(unknownHistorical.getDetailCode());
    }

    @Test
    void viewRecordsKeepBackwardCompatibleConstructors() {
        var legacyTime = new HotelTimeContextService.View(
                "America/New_York", LocalDate.of(2026, 12, 24),
                ZonedDateTime.now(), LocalDate.of(2026, 12, 24), "CURRENT", null
        );
        assertNull(legacyTime.reasonCode());
        assertNull(legacyTime.reasonParams());

        var legacyEligibility = new RoomReleaseEligibility(false, "Room must be in MAINTENANCE before release");
        assertNull(legacyEligibility.reasonCode());
        var codedEligibility = new RoomReleaseEligibility(false, "Room must be in MAINTENANCE before release", "ROOM_RELEASE_STATUS");
        assertEquals("ROOM_RELEASE_STATUS", codedEligibility.reasonCode());
    }
}
