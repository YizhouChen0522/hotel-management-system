package com.johnny.hotel.finance;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.finance.FinanceDetailModels.BookingDetail;
import com.johnny.hotel.finance.FinanceDetailModels.FolioDetail;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/staff/finance")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('FINANCE','OWNER','SUPER_ADMIN')")
public class FinanceDetailController {
    private final FinanceDetailService service;

    @GetMapping("/bookings/{id}")
    public Result<BookingDetail> booking(@PathVariable Long id) {
        return Result.success(service.booking(id));
    }

    @GetMapping("/folios/{id}")
    public Result<FolioDetail> folio(@PathVariable Long id) {
        return Result.success(service.folio(id));
    }
}
