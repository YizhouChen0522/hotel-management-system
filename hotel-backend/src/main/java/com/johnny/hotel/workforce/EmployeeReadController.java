package com.johnny.hotel.workforce;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.pagination.PageResult;
import com.johnny.hotel.pagination.PaginationSupport;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workforce/employees")
@PreAuthorize("hasAnyRole('HR_ADMIN','MANAGER','OWNER','SUPER_ADMIN')")
@RequiredArgsConstructor
public class EmployeeReadController {
    private final EmployeeReadMapper mapper;
    private final PaginationSupport pagination;

    @GetMapping
    public Result<PageResult<EmployeeSummary>> page(
        @RequestParam(required = false) String query,
        @RequestParam(required = false) Integer status,
        @RequestParam(required = false) String role,
        @RequestParam(defaultValue = "1") Integer page,
        @RequestParam(defaultValue = "20") Integer pageSize
    ) {
        var window = pagination.window(page, pageSize, true);
        String search = query == null ? null : query.trim();
        List<EmployeeSummary> items = pagination.limit(window) == 0
            ? List.of()
            : mapper.page(search, status, role, window.offset(), pagination.limit(window));
        return Result.success(pagination.result(window, items, mapper.count(search, status, role)));
    }

    @GetMapping("/{id}")
    public Result<EmployeeSummary> detail(@PathVariable Long id) {
        EmployeeSummary employee = mapper.detail(id);
        if (employee == null) {
            throw new BusinessException(404, "Employee not found");
        }
        return Result.success(employee);
    }
}
