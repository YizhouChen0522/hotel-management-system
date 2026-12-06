import { apiFetch } from '../../lib/api/client'
import type { TaskAssigneeOption, TaskDetail, TaskInboxFilters, TaskInboxPage } from '../../types/task-inbox'
import type { WorkOrderTaskView } from '../../types/work-order'

export function listInbox(filters: TaskInboxFilters, page: number, pageSize: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  for (const [key, value] of Object.entries(filters)) {
    if (value.trim()) params.set(key, value.trim())
  }
  return apiFetch<TaskInboxPage>(`/api/staff/tasks/inbox?${params}`, { signal })
}

export function findAssignees(taskId: number, query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ query: query.trim() })
  return apiFetch<TaskAssigneeOption[]>(`/api/staff/tasks/inbox/${taskId}/assignees?${params}`, { signal })
}

export const getTask = (id: number, signal?: AbortSignal) =>
  apiFetch<WorkOrderTaskView>(`/api/tasks/${id}`, { signal })

export const getTaskDetail = (id: number, signal?: AbortSignal) =>
  apiFetch<TaskDetail>(`/api/staff/tasks/inbox/${id}`, { signal })

export const claimTask = (id: number) =>
  apiFetch<WorkOrderTaskView>(`/api/tasks/${id}/claim`, { method: 'POST' })

export const acceptTask = (id: number) =>
  apiFetch<WorkOrderTaskView>(`/api/tasks/${id}/accept`, { method: 'POST' })

export function updateTodo(id: number, action: 'block' | 'resume' | 'complete', note: string) {
  return apiFetch<unknown>(`/api/todos/${id}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ note: note.trim() || null }),
  })
}

export function assignTask(id: number, assigneeUserId: number, reassign: boolean) {
  return apiFetch<WorkOrderTaskView>(`/api/admin/tasks/${id}/${reassign ? 'reassign' : 'assign'}`, {
    method: 'POST',
    body: JSON.stringify({ assigneeUserIds: [assigneeUserId] }),
  })
}
