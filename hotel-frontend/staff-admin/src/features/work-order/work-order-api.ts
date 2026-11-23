import { apiFetch } from '../../lib/api/client'
import type { WorkOrder, WorkOrderBoardItem, WorkOrderFilters, WorkOrderPage, WorkOrderTaskView, WorkOrderTodo } from '../../types/work-order'

export function listWorkOrders(filters: WorkOrderFilters, page: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), pageSize: '20' })
  for (const [key, value] of Object.entries(filters)) {
    if (value.trim()) params.set(key === 'query' ? 'query' : key, value.trim())
  }
  return apiFetch<WorkOrderPage>(`/api/work-orders/board?${params}`, { signal })
}

export const getWorkOrder = (id: number, signal?: AbortSignal) =>
  apiFetch<WorkOrder>(`/api/work-orders/${id}`, { signal })

export const getWorkOrderBoardItem = (id: number, signal?: AbortSignal) =>
  apiFetch<WorkOrderBoardItem>(`/api/work-orders/board/${id}`, { signal })

export const getWorkOrderTask = (id: number, signal?: AbortSignal) =>
  apiFetch<WorkOrderTaskView>(`/api/work-orders/${id}/task`, { signal })

export const getMyWorkOrderTodos = (signal?: AbortSignal) =>
  apiFetch<{ items: WorkOrderTodo[] }>('/api/todos/my?page=1&pageSize=100', { signal })

export function createWorkOrder(request: {
  roomId: number
  requestKey: string
  damageType: string
  description: string
  severity: string
  blocksRoomRelease: boolean
}) {
  return apiFetch<WorkOrder>('/api/work-orders', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export const claimWorkOrder = (taskId: number) =>
  apiFetch<WorkOrderTaskView>(`/api/tasks/${taskId}/claim`, { method: 'POST' })

export const acceptWorkOrder = (taskId: number) =>
  apiFetch<WorkOrderTaskView>(`/api/tasks/${taskId}/accept`, { method: 'POST' })

export function updateWorkOrderTodo(todoId: number, action: 'block' | 'resume', note: string) {
  return apiFetch<WorkOrderTodo>(`/api/todos/${todoId}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ note: note.trim() || null }),
  })
}

export function assignWorkOrder(taskId: number, assigneeUserId: number, reassign: boolean) {
  return apiFetch<WorkOrderTaskView>(`/api/admin/tasks/${taskId}/${reassign ? 'reassign' : 'assign'}`, {
    method: 'POST',
    body: JSON.stringify({ assigneeUserIds: [assigneeUserId] }),
  })
}

export function completeWorkOrder(id: number, note: string, actualCost: string) {
  return apiFetch<WorkOrder>(`/api/work-orders/${id}/complete`, {
    method: 'POST',
    body: JSON.stringify({ note: note.trim() || null, actualCost: actualCost ? Number(actualCost) : null }),
  })
}

export function cancelWorkOrder(id: number, note: string) {
  return apiFetch<WorkOrder>(`/api/work-orders/${id}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ note: note.trim() || null }),
  })
}
