package com.johnny.hotel.workorder;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.pagination.PageResult;
import com.johnny.hotel.pagination.PaginationSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class WorkOrderBoardService {
    private final WorkOrderBoardMapper mapper;
    private final WorkOrderAccess access;
    private final PaginationSupport pagination;

    public WorkOrderBoardItem get(Long id) {
        access.actor();
        var item = mapper.get(id);
        if (item == null) {
            throw new BusinessException(404, "WorkOrder not found");
        }
        return item;
    }

    public PageResult<WorkOrderBoardItem> page(Integer status, Long roomId,
                                                Integer severity, Long assigneeId,
                                                String query, Integer page, Integer pageSize) {
        access.actor();
        if (status != null && (status < 0 || status > 2)) {
            throw new BusinessException("Invalid WorkOrder status");
        }
        if (severity != null && (severity < 0 || severity > 3)) {
            throw new BusinessException("Invalid WorkOrder severity");
        }
        if ((roomId != null && roomId < 1) || (assigneeId != null && assigneeId < 1)) {
            throw new BusinessException("Invalid room or assignee");
        }
        String normalized = query == null ? null : query.trim();
        if (normalized != null && normalized.length() > 80) {
            throw new BusinessException("Search must be at most 80 characters");
        }
        var window = pagination.window(page, pageSize, true);
        int limit = pagination.limit(window);
        List<WorkOrderBoardItem> rows = limit == 0 ? List.of() : mapper.page(
                status, roomId, severity, assigneeId, normalized, window.offset(), limit);
        return pagination.result(window, rows,
                mapper.count(status, roomId, severity, assigneeId, normalized));
    }
}
