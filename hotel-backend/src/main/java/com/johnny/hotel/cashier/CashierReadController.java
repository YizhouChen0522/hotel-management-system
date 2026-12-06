package com.johnny.hotel.cashier;

import com.johnny.hotel.cashier.CashierModels.Drawer;
import com.johnny.hotel.cashier.CashierModels.Movement;
import com.johnny.hotel.common.Result;
import com.johnny.hotel.pagination.PageResult;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cashier")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('STAFF','MANAGER','FINANCE','OWNER','SUPER_ADMIN')")
public class CashierReadController {
    private final CashierService service;

    @GetMapping("/shifts/mine")
    public Result<PageResult<CashierModels.Shift>> myShifts(@RequestParam(required = false) Integer page,
                                                             @RequestParam(required = false) Integer pageSize) {
        return Result.success(service.myShifts(page, pageSize));
    }

    @GetMapping("/drawers")
    public Result<PageResult<Drawer>> drawers(@RequestParam(required = false) Integer page,
                                               @RequestParam(required = false) Integer pageSize) {
        return Result.success(service.drawers(page, pageSize));
    }

    @GetMapping("/drawers/{id}")
    public Result<Drawer> drawer(@PathVariable Long id) {
        return Result.success(service.drawer(id));
    }

    @GetMapping("/shifts/{id}/movements")
    public Result<PageResult<Movement>> movements(@PathVariable Long id,
                                                   @RequestParam(required = false) Integer page,
                                                   @RequestParam(required = false) Integer pageSize) {
        return Result.success(service.movements(id, page, pageSize));
    }
}
