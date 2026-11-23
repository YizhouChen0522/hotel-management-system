export const workOrderStatus = (status: number) =>
  ({ 0: '待处理', 1: '已完成', 2: '已取消' } as Record<number, string>)[status] || `未知状态 ${status}`

export const workOrderPriority = (priority: number) =>
  ({ 0: '低', 1: '中', 2: '高', 3: '紧急' } as Record<number, string>)[priority] || `未知优先级 ${priority}`

export const taskStatus = (status: number) =>
  ({ 0: '待认领/分派', 1: '处理中', 2: '已完成', 3: '已取消', 4: '受阻' } as Record<number, string>)[status] || `未知任务状态 ${status}`

export const roomStatus = (status: number) =>
  ({ 0: 'DISABLED', 1: 'AVAILABLE', 2: 'BOOKED', 3: 'MAINTENANCE', 4: 'OCCUPIED' } as Record<number, string>)[status] || `未知房态 ${status}`

export const taskRecordType = (type: number) =>
  ({
    0: '创建任务', 1: '认领任务', 2: '分派负责人', 3: '接受任务',
    4: '完成任务', 5: '强制完成', 6: '重新分派', 7: '取消任务',
    8: '创建待办', 9: '确认待办', 10: '标记受阻', 11: '恢复处理',
    12: '完成待办', 13: '任务受阻', 14: '任务恢复',
    16: '增加负责人', 17: '结束原待办',
  } as Record<number, string>)[type] || `处理事件 ${type}`
