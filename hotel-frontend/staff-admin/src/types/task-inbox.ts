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
  assigneeId: string
  query: string
}

export interface TaskAssigneeOption {
  userId: number
  displayName: string
  roleCodes: string
}
