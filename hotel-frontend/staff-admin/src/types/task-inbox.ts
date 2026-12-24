export interface TaskInboxItem {
  id: number
  taskType: number
  status: number
  title: string
  description: string | null
  targetRole: string | null
  priority: number | null
  completionRoute: string
  roomId: number | null
  roomNumber: string | null
  workOrderId: number | null
  turnoverId: number | null
  assignees: string | null
  assignedToMe: boolean
  claimable: boolean
  assignmentSupported: boolean
  myTodoId: number | null
  myTodoStatus: number | null
  createTime: string
  updateTime: string
}

export interface TaskInboxPage {
  items: TaskInboxItem[]
  page: number
  pageSize: number
  total: number
  hasNext: boolean
}

export interface TaskInboxFilters {
  scope: 'mine' | 'claimable' | 'team'
  status: string
  type: string
  targetRole: string
  assigneeId: string
  query: string
}

export interface TaskAssigneeOption {
  userId: number
  displayName: string
  roleCodes: string
}

export interface TaskDetail {
  view: {
    task: {
      id: number; taskType: number; status: number; title: string
      description: string | null; targetRole: string | null; sourceKey: string | null
      departmentId: number | null; createdBy: number; createTime: string; updateTime: string
    }
    assignments: Array<{
      id: number; assigneeUserId: number; assignedBy: number
      status: number; isCurrent: number; createTime: string
    }>
    records: Array<{
      id: number; recordType: number; actorUserId: number
      detail: string | null; detailCode?: string | null
      detailParams?: Record<string, unknown> | null; createTime: string
    }>
  }
  context: {
    roomId: number | null; roomNumber: string | null
    workOrderId: number | null; turnoverId: number | null
  }
  myTodo: { id: number; status: number; isActive: number } | null
  blockReason: string | null
  blockedBy: number | null
  blockedAt: string | null
}
