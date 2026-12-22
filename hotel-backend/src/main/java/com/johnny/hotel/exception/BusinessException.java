package com.johnny.hotel.exception;

public class BusinessException extends RuntimeException {
    private final int code;
    private final String errorCode;

    public BusinessException(String message) {
        super(message);
        this.code = 400;
        this.errorCode = null;
    }
    public BusinessException(Integer code, String message) {
        super(message);
        this.code = code;
        this.errorCode = null;
    }

    public BusinessException(Integer code, String errorCode, String message) {
        super(message);
        this.code = code;
        this.errorCode = errorCode;
    }
    public int getCode() {
        return code;
    }

    public String getErrorCode() {
        return errorCode;
    }

}
