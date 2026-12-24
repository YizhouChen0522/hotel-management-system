package com.johnny.hotel.finance;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.Map;

public final class FinanceOperationsModels {
 private FinanceOperationsModels(){}
 @Data @Builder @NoArgsConstructor @AllArgsConstructor public static class Dashboard {
  private LocalDate fromBusinessDate; private LocalDate toBusinessDate;
  private BigDecimal roomRevenue; private BigDecimal otherRevenue; private BigDecimal negativeAdjustments;
  private BigDecimal totalRecognizedRevenue; private BigDecimal externalInflow; private BigDecimal externalOutflow;
  private BigDecimal netExternalCashMovement;
  private BigDecimal totalPaidExpense; private BigDecimal netCashOperatingMovement;
  private BigDecimal arOutstanding;
  private String moneyMovementCoverage;
 }
 @Data @Builder @NoArgsConstructor @AllArgsConstructor public static class CategoryExpense {private String category;private BigDecimal amount;}
 @Data @Builder @NoArgsConstructor @AllArgsConstructor public static class FinanceException {
  private String sourceType; private Long sourceId; private String exceptionType; private String reason;
  private String status; private LocalDate businessDate; private LocalDateTime occurredAt; private LocalDateTime updatedAt;
  @JsonInclude(JsonInclude.Include.NON_NULL) private String reasonCode;
  @JsonInclude(JsonInclude.Include.NON_NULL) private Map<String, Object> reasonParams;
  @JsonIgnore private String rawReasonDetail;
  @JsonIgnore private String rawParam1;
  @JsonIgnore private String rawParam2;
 }
}
