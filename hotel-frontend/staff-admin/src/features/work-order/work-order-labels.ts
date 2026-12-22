import type { Locale } from '../../i18n/locale'

export const workOrderStatus = (status: number, locale: Locale = 'zh-CN') =>
  (locale === 'en'
    ? ({ 0: 'Open', 1: 'Completed', 2: 'Cancelled' } as Record<number, string>)[status] || `Unknown status ${status}`
    : ({ 0: '待处理', 1: '已完成', 2: '已取消' } as Record<number, string>)[status] || `未知状态 ${status}`)

export const workOrderPriority = (priority: number, locale: Locale = 'zh-CN') =>
  (locale === 'en'
    ? ({ 0: 'Low', 1: 'Medium', 2: 'High', 3: 'Urgent' } as Record<number, string>)[priority] || `Unknown priority ${priority}`
    : ({ 0: '低', 1: '中', 2: '高', 3: '紧急' } as Record<number, string>)[priority] || `未知优先级 ${priority}`)

export const taskStatus = (status: number, locale: Locale = 'zh-CN') =>
  (locale === 'en'
    ? ({ 0: 'Unclaimed / unassigned', 1: 'In progress', 2: 'Completed', 3: 'Cancelled', 4: 'Blocked' } as Record<number, string>)[status] || `Unknown task status ${status}`
    : ({ 0: '待认领/分派', 1: '处理中', 2: '已完成', 3: '已取消', 4: '受阻' } as Record<number, string>)[status] || `未知任务状态 ${status}`)

export const roomStatus = (status: number, locale: Locale = 'zh-CN') =>
  (locale === 'en'
    ? ({ 0: 'Disabled', 1: 'Available', 2: 'Booked', 3: 'Maintenance', 4: 'Occupied' } as Record<number, string>)[status] || `Unknown room status ${status}`
    : ({ 0: '已停用', 1: '可售', 2: '已预订', 3: '维修中', 4: '入住中' } as Record<number, string>)[status] || `未知房态 ${status}`)

export const taskRecordType = (type: number, locale: Locale = 'zh-CN') =>
  (locale === 'en' ? ({
    0: 'Task created', 1: 'Task claimed', 2: 'Assignee assigned', 3: 'Task accepted',
    4: 'Task completed', 5: 'Forced completion', 6: 'Reassigned', 7: 'Task cancelled',
    8: 'To-do created', 9: 'To-do accepted', 10: 'Blocked', 11: 'Resumed',
    12: 'To-do completed', 13: 'Task blocked', 14: 'Task resumed',
    16: 'Assignee added', 17: 'Previous to-do closed',
  } as Record<number, string>)[type] || `Activity ${type}` : ({
    0: '创建任务', 1: '认领任务', 2: '分派负责人', 3: '接受任务',
    4: '完成任务', 5: '强制完成', 6: '重新分派', 7: '取消任务',
    8: '创建待办', 9: '确认待办', 10: '标记受阻', 11: '恢复处理',
    12: '完成待办', 13: '任务受阻', 14: '任务恢复',
    16: '增加负责人', 17: '结束原待办',
  } as Record<number, string>)[type] || `处理事件 ${type}`)
