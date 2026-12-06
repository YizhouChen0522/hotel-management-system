package com.johnny.hotel.finance;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.finance.FinanceWorkbenchModels.*;
import com.johnny.hotel.pagination.PageResult;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/staff/finance")
@RequiredArgsConstructor
public class FinanceWorkbenchController {
    private final FinanceWorkbenchService service;

    @GetMapping("/overview")
    @PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
    public Result<Overview> overview() {
        return Result.success(service.overview());
    }

    @GetMapping("/refunds")
    @PreAuthorize("hasAnyRole('FINANCE','MANAGER','OWNER','SUPER_ADMIN')")
    public Result<PageResult<RefundRow>> refunds(@RequestParam(required = false) Integer status,
                                                 @RequestParam(required = false) String type,
                                                 @RequestParam(required = false) Integer page,
                                                 @RequestParam(required = false) Integer pageSize) {
        return Result.success(service.refunds(status, type, page, pageSize));
    }

    @GetMapping("/deposit-settlements/pending")
    @PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
    public Result<PageResult<DepositSettlementRow>> pendingSettlements(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize) {
        return Result.success(service.pendingSettlements(page, pageSize));
    }

    @GetMapping("/deposit-settlements")
    @PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
    public Result<PageResult<SettlementRow>> settlements(
            @RequestParam(required = false) Integer status,
            @RequestParam(required = false) String kind,
            @RequestParam(required = false) Long bookingId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize) {
        return Result.success(service.settlements(status, kind, bookingId, page, pageSize));
    }

    @GetMapping("/deposit-settlements/{id}")
    @PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
    public Result<SettlementRow> settlement(@PathVariable Long id) {
        return Result.success(service.settlement(id));
    }

    @GetMapping("/deposit-settlements/{id}/provider-refund")
    @PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
    public Result<ProviderRefundProgress> providerRefund(@PathVariable Long id) {
        return Result.success(service.providerRefund(id));
    }

    @GetMapping("/deposit-settlements/{id}/refund-eligibility")
    @PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
    public Result<SettlementRefundEligibility> refundEligibility(@PathVariable Long id) {
        return Result.success(service.refundEligibility(id));
    }
}
