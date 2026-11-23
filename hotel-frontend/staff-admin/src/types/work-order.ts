export interface WorkOrderBoardItem {
  id: number
  taskId: number
  roomId: number
  roomNumber: string
  roomTypeName: string
  roomStatus: number
  damageType: string
  description: string
  severity: number
  status: number
  blocksRoomRelease: boolean
  taskStatus: number
  assignees: string | null
  reportedBy: number
  createTime: string
  updateTime: string
  resolvedTime: string | null
  cancelledTime: string | null
}

export interface WorkOrder {
  id: number
  taskId: number
  roomId: number
  damageType: string
  description: string
  severity: number
  status: number
  blocksRoomRelease: boolean
  estimatedCost: number | null
  actualCost: number | null
  createTime: string
  updateTime: string
  resolvedTime: string | null
  cancelledTime: string | null
}

export interface WorkOrderTaskView {
  task: { id: number; status: number; executionType: number; completedTime: string | null }
  assignments: Array<{ id: number; assigneeUserId: number; status: number; isCurrent: number }>
  records: Array<{ id: number; actorUserId: number; recordType: number; detail: string | null; createTime: string }>
}

export interface WorkOrderTodo {
  id: number
  taskId: number
  status: number
  isActive: number
}

export interface WorkOrderPage {
  items: WorkOrderBoardItem[]
  total: number
  page: number
  pageSize: number
  hasNext: boolean
}

export interface WorkOrderFilters {
  status: string
  roomId: string
  severity: string
  assigneeId: string
  query: string
}
