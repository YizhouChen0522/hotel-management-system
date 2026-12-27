package com.johnny.hotel.task;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.pagination.PageResult;
import com.johnny.hotel.pagination.PaginationSupport;
import com.johnny.hotel.workorder.WorkOrderAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class TaskInboxService {
    private final TaskInboxMapper mapper;
    private final HotelTaskMapper tasks;
    private final HotelTaskService taskService;
    private final WorkOrderAccess access;
    private final PaginationSupport pagination;

    public PageResult<TaskInboxItem> page(String scope, Integer status, Integer type,
                                           String targetRole,
                                           Long assigneeId, String query,
                                           Integer page, Integer pageSize) {
        var actor = access.taskActor();
        if (!Set.of("team", "mine", "claimable").contains(scope)) {
            throw new BusinessException("Invalid task scope");
        }
        if (status != null && (status < 0 || status > 4)) {
            throw new BusinessException("Invalid task status");
        }
        if (type != null && !Set.of(0, 1, 3, 4, 5, 6).contains(type)) {
            throw new BusinessException("Invalid task type");
        }
        if (targetRole != null && !Set.of("STAFF", "FINANCE", "MANAGER", "OWNER", "SUPER_ADMIN")
                .contains(targetRole)) {
            throw new BusinessException("Invalid target role");
        }
        if (assigneeId != null && assigneeId < 1) {
            throw new BusinessException("Invalid assignee");
        }
        String search = normalize(query);
        var window = pagination.window(page, pageSize, true);
        var roles = actor.roles().stream().sorted().toList();
        var rows = mapper.page(scope, actor.id(), roles, status, type, targetRole,
                assigneeId, search, window.offset(), window.pageSize());
        return pagination.result(window, rows,
                mapper.count(scope, actor.id(), roles, status, type, targetRole, assigneeId, search));
    }

    public TaskInboxDetail detail(Long id) {
        var actor = access.taskActor();
        var view = taskService.get(id);
        var context = mapper.context(id);
        var todo = mapper.myTodo(id, actor.id());
        TaskRecord blocked = null;
        if (Integer.valueOf(4).equals(view.getTask().getStatus())
                || todo != null && Integer.valueOf(3).equals(todo.getStatus())) {
            var records = view.getRecords();
            for (int index = records.size() - 1; index >= 0; index--) {
                var record = records.get(index);
                if (record.getRecordType() == TaskRecordType.TODO_RESUMED.getCode()
                        || record.getRecordType() == TaskRecordType.TASK_RESUMED.getCode()) break;
                if (record.getRecordType() == TaskRecordType.TODO_BLOCKED.getCode()) {
                    blocked = record;
                    break;
                }
            }
        }
        return new TaskInboxDetail(view, context, todo,
                blocked == null ? null : blocked.getDetail(),
                blocked == null ? null : blocked.getActorUserId(),
                blocked == null ? null : blocked.getCreateTime());
    }

    public List<TaskAssigneeOption> assignees(Long taskId, String query) {
        var actor = access.taskActor();
        access.manager(actor);
        var task = taskId == null ? null : tasks.find(taskId);
        if (task == null) {
            throw new BusinessException(404, "Task not found");
        }
        if (task.getDepartmentId() != null || Integer.valueOf(1).equals(task.getDepartmentRoot())) {
            throw new BusinessException(409, "Use department task routing for assignments");
        }
        return mapper.assignees(taskId, normalize(query));
    }

    private String normalize(String query) {
        String normalized = query == null ? null : query.trim();
        if (normalized != null && normalized.length() > 80) {
            throw new BusinessException("Search must be at most 80 characters");
        }
        return normalized == null || normalized.isEmpty() ? null : normalized;
    }
}
