package com.johnny.hotel.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

import java.util.Map;

@Data
public class Result<T> {

    private Integer code;
    private String message;
    private T data;
    private String errorCode;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Map<String, Object> errorParams;

    private Result(Integer code, String message, T data) {
        this.code = code;
        this.message = message;
        this.data = data;
    }

    public static <T> Result<T> success(T data) {
        return new Result<>(200, "success", data);
    }

    public static <T> Result<T> success() {
        return new Result<>(200, "success", null);
    }

    public static <T> Result<T> error(Integer code, String message) {
        return new Result<>(code, message, null);
    }

    public static <T> Result<T> error(Integer code, String message, String errorCode) {
        return error(code, message, errorCode, null);
    }

    public static <T> Result<T> error(Integer code, String message, String errorCode, Map<String, Object> errorParams) {
        Result<T> result = new Result<>(code, message, null);
        result.errorCode = errorCode;
        result.errorParams = (errorParams == null || errorParams.isEmpty()) ? null : errorParams;
        return result;
    }
}
