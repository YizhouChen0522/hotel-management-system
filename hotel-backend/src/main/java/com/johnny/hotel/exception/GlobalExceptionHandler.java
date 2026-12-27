package com.johnny.hotel.exception;

import com.johnny.hotel.common.Result;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(org.springframework.web.servlet.resource.NoResourceFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public Result<Void> handleMissingResource(Exception e) {
        return Result.error(404, "Resource not found", "RESOURCE_NOT_FOUND");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    @ResponseStatus(HttpStatus.METHOD_NOT_ALLOWED)
    public Result<Void> handleMethodNotAllowed(HttpRequestMethodNotSupportedException e) {
        return Result.error(405, "Method not allowed", "METHOD_NOT_ALLOWED");
    }

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<Result<Void>> handleBusinessException(BusinessException e) {
        int status = e.getCode() >= 400 && e.getCode() <= 599 ? e.getCode() : 400;
        String errorCode = e.getErrorCode() != null ? e.getErrorCode() : BusinessErrorCatalog.codeFor(e.getMessage());
        return ResponseEntity.status(status)
                .body(Result.error(status, e.getMessage(), errorCode, e.getErrorParams()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Result<Void> handleValidationException(MethodArgumentNotValidException e) {
        FieldError fieldError = e.getBindingResult().getFieldErrors().isEmpty()
                ? null : e.getBindingResult().getFieldErrors().get(0);
        if (fieldError == null) {
            return Result.error(400, "Invalid request", "VALIDATION_FAILED");
        }
        String message = fieldError.getDefaultMessage() != null ? fieldError.getDefaultMessage() : "Invalid request";
        String constraint = fieldError.getCode();
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("field", fieldError.getField());
        String errorCode = validationErrorCode(constraint, fieldError, params);
        return Result.error(400, message, errorCode, params);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Result<Void> handleConstraintViolation(ConstraintViolationException e) {
        ConstraintViolation<?> violation = e.getConstraintViolations().stream().findFirst().orElse(null);
        if (violation == null) {
            return Result.error(400, "Invalid request", "VALIDATION_FAILED");
        }
        String message = violation.getMessage() != null ? violation.getMessage() : "Invalid request";
        Map<String, Object> params = new LinkedHashMap<>();
        String path = violation.getPropertyPath() == null ? null : violation.getPropertyPath().toString();
        if (path != null && !path.isBlank()) {
            int dot = path.lastIndexOf('.');
            params.put("field", dot >= 0 ? path.substring(dot + 1) : path);
        }
        String annotationName = violation.getConstraintDescriptor() == null
                || violation.getConstraintDescriptor().getAnnotation() == null
                ? null : violation.getConstraintDescriptor().getAnnotation().annotationType().getSimpleName();
        String errorCode = validationErrorCodeFromAttributes(
                annotationName,
                violation.getConstraintDescriptor() == null ? Map.of() : violation.getConstraintDescriptor().getAttributes(),
                params);
        return Result.error(400, message, errorCode, params);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Result<Void> handleMissingParameter(MissingServletRequestParameterException e) {
        return Result.error(400, "Invalid request", "VALIDATION_FIELD_REQUIRED",
                Map.of("field", e.getParameterName()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public Result<Void> handleAccessDeniedException(AccessDeniedException e) {
        return Result.error(403, "Forbidden", "AUTH_FORBIDDEN");
    }

    @ExceptionHandler({org.springframework.http.converter.HttpMessageNotReadableException.class,
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Result<Void> handleMalformed(Exception e) {
        return Result.error(400, "Invalid request", "REQUEST_INVALID");
    }

    @ExceptionHandler(org.springframework.dao.DataAccessException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Result<Void> handleDatabase(Exception e) {
        return Result.error(409, "Conflicting data or concurrent operation; retry or verify the resource", "DATA_CONFLICT");
    }

    @ExceptionHandler(Exception.class)
    @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    public Result<Void> handleException(Exception e) {
        return Result.error(500, "Internal server error", "INTERNAL_SERVER_ERROR");
    }

    private String validationErrorCode(String constraint, FieldError fieldError, Map<String, Object> params) {
        Map<String, Object> attrs = Map.of();
        try {
            if (fieldError.contains(ConstraintViolation.class)) {
                ConstraintViolation<?> violation = fieldError.unwrap(ConstraintViolation.class);
                if (violation != null && violation.getConstraintDescriptor() != null) {
                    attrs = violation.getConstraintDescriptor().getAttributes();
                }
            }
        } catch (RuntimeException ignored) {
            attrs = Map.of();
        }
        return validationErrorCodeFromAttributes(constraint, attrs, params);
    }

    private String validationErrorCodeFromAttributes(String constraint, Map<String, Object> attrs,
                                                     Map<String, Object> params) {
        if (constraint == null) {
            return "VALIDATION_FAILED";
        }
        return switch (constraint) {
            case "NotNull", "NotBlank", "NotEmpty" -> "VALIDATION_FIELD_REQUIRED";
            case "Email" -> "VALIDATION_FIELD_EMAIL";
            case "Size" -> {
                Object min = attrs.get("min");
                Object max = attrs.get("max");
                if (min instanceof Number n && n.intValue() > 0) params.put("min", n.intValue());
                if (max instanceof Number n && n.intValue() < Integer.MAX_VALUE) params.put("max", n.intValue());
                if (params.containsKey("min") && params.containsKey("max")) yield "VALIDATION_FIELD_SIZE_RANGE";
                if (params.containsKey("max")) yield "VALIDATION_FIELD_MAX_LENGTH";
                if (params.containsKey("min")) yield "VALIDATION_FIELD_MIN_LENGTH";
                yield "VALIDATION_FAILED";
            }
            case "Min", "DecimalMin" -> {
                Object value = attrs.get("value");
                if (value != null) params.put("min", value.toString());
                yield params.containsKey("min") ? "VALIDATION_FIELD_MIN" : "VALIDATION_FAILED";
            }
            case "Max", "DecimalMax" -> {
                Object value = attrs.get("value");
                if (value != null) params.put("max", value.toString());
                yield params.containsKey("max") ? "VALIDATION_FIELD_MAX" : "VALIDATION_FAILED";
            }
            case "Positive" -> "VALIDATION_FIELD_POSITIVE";
            case "PositiveOrZero" -> "VALIDATION_FIELD_NON_NEGATIVE";
            case "Pattern" -> "VALIDATION_FIELD_FORMAT";
            default -> "VALIDATION_FAILED";
        };
    }
}
