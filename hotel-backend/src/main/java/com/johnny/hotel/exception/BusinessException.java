package com.johnny.hotel.exception;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

public class BusinessException extends RuntimeException {
    private final int code;
    private final String errorCode;
    private final Map<String, Object> errorParams;

    public BusinessException(String message) {
        this(400, null, message, null);
    }

    public BusinessException(Integer code, String message) {
        this(code, null, message, null);
    }

    public BusinessException(Integer code, String errorCode, String message) {
        this(code, errorCode, message, null);
    }

    public BusinessException(Integer code, String errorCode, String message, Map<String, Object> errorParams) {
        super(message);
        this.code = code == null ? 400 : code;
        this.errorCode = errorCode;
        this.errorParams = sanitize(errorParams);
    }

    public static BusinessException coded(String errorCode, String message) {
        return new BusinessException(400, errorCode, message, null);
    }

    public static BusinessException coded(String errorCode, String message, Map<String, Object> errorParams) {
        return new BusinessException(400, errorCode, message, errorParams);
    }

    public int getCode() {
        return code;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public Map<String, Object> getErrorParams() {
        return errorParams;
    }

    private static Map<String, Object> sanitize(Map<String, Object> input) {
        if (input == null || input.isEmpty()) {
            return null;
        }
        Map<String, Object> safe = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : input.entrySet()) {
            if (entry.getKey() == null || entry.getValue() == null) {
                continue;
            }
            Object value = entry.getValue();
            if (value instanceof String || value instanceof Number || value instanceof Boolean
                    || value instanceof java.time.temporal.TemporalAccessor) {
                safe.put(entry.getKey(), value instanceof java.time.temporal.TemporalAccessor ? value.toString() : value);
            }
        }
        return safe.isEmpty() ? null : Collections.unmodifiableMap(safe);
    }
}
