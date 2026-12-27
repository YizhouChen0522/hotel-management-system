package com.johnny.hotel.task;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.pagination.PageResult;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/staff/tasks/inbox")
@PreAuthorize("hasAnyRole('STAFF', 'FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN')")
public class TaskInboxController {
    private final TaskInboxService service;

    @GetMapping
    public Result<PageResult<TaskInboxItem>> page(
            @RequestParam(defaultValue = "mine") String scope,
            @RequestParam(required = false) Integer status,
            @RequestParam(required = false) Integer type,
            @RequestParam(required = false) String targetRole,
            @RequestParam(required = false) Long assigneeId,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer pageSize) {
        return Result.success(service.page(scope, status, type, targetRole, assigneeId, query, page, pageSize));
    }

    @GetMapping("/{taskId}")
    public Result<TaskInboxDetail> detail(@PathVariable Long taskId) {
        return Result.success(service.detail(taskId));
    }

    @GetMapping("/{taskId}/assignees")
    @PreAuthorize("hasAnyRole('MANAGER', 'OWNER', 'SUPER_ADMIN')")
    public Result<List<TaskAssigneeOption>> assignees(
            @PathVariable Long taskId, @RequestParam(required = false) String query) {
        return Result.success(service.assignees(taskId, query));
    }
}
