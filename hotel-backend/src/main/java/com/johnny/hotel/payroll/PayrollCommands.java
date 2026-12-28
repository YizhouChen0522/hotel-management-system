package com.johnny.hotel.payroll;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class PayrollCommands {
    private PayrollCommands() {
    }

    @Data
    public static class CompensationCreate {
        @NotNull
        Long employeeId;
        @NotBlank
        String payType;
        @NotBlank
        String currency;
        @NotBlank
        String reason;
        BigDecimal baseAmount;
        BigDecimal hourlyRate;
        @NotNull
        LocalDate effectiveFrom;
        LocalDate effectiveTo;
    }

    @Data
    public static class PolicyWrite {
        String monthlyUnpaidMode;
        String hourlyPaidLeaveMode;
        @NotBlank
        String roundingMode;
        BigDecimal standardDays;
        BigDecimal standardHoursPerDay;
    }

    @Data
    public static class PeriodCreate {
        @NotNull
        LocalDateTime periodStart;
        @NotNull
        LocalDateTime periodEnd;
        @NotBlank
        String currency;
        @NotBlank
        String requestKey;
        @NotEmpty
        List<@NotNull Long> employeeIds;
    }

    @Data
    public static class AdjustmentCreate {
        @NotBlank
        String type;
        @NotBlank
        String direction;
        @NotBlank
        String reason;
        @NotBlank
        String requestKey;
        @NotNull
        BigDecimal amount;
    }

    @Data
    public static class PaymentConfirm {
        @NotBlank
        String method;
        String externalReference;
        @NotBlank
        String requestKey;
    }
}
