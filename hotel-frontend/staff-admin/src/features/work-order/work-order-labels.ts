import { i18next } from '../../i18n/instance'
import type { Locale } from '../../i18n/locale'

const workOrderStatuses: Record<number, string> = {
  0: 'workOrder.open', 1: 'workOrder.completed', 2: 'workOrder.cancelled',
}
const priorities: Record<number, string> = {
  0: 'priority.low', 1: 'priority.medium', 2: 'priority.high', 3: 'priority.urgent',
}
const taskStatuses: Record<number, string> = {
  0: 'task.unclaimed', 1: 'task.inProgress', 2: 'task.completed',
  3: 'task.cancelled', 4: 'task.blocked',
}
const roomStatuses: Record<number, string> = {
  0: 'room.disabled', 1: 'room.available', 2: 'room.booked',
  3: 'room.maintenance', 4: 'room.occupied',
}
const taskRecords: Record<number, string> = {
  0: 'taskRecord.created', 1: 'taskRecord.claimed', 2: 'taskRecord.assigned',
  3: 'taskRecord.accepted', 4: 'taskRecord.completed', 5: 'taskRecord.forceCompleted',
  6: 'taskRecord.reassigned', 7: 'taskRecord.cancelled', 8: 'taskRecord.todoCreated',
  9: 'taskRecord.todoAccepted', 10: 'taskRecord.blocked', 11: 'taskRecord.resumed',
  12: 'taskRecord.todoCompleted', 13: 'taskRecord.taskBlocked',
  14: 'taskRecord.taskResumed', 16: 'taskRecord.assigneeAdded',
  17: 'taskRecord.previousTodoClosed',
}

function label(keys: Record<number, string>, value: number, locale: Locale): string {
  const key = keys[value]
  if (key) return i18next.t(key, { ns: 'common', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped business value: ${value}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value })
}

export const workOrderStatus = (value: number, locale: Locale = 'zh-CN') => label(workOrderStatuses, value, locale)
export const workOrderPriority = (value: number, locale: Locale = 'zh-CN') => label(priorities, value, locale)
export const taskStatus = (value: number, locale: Locale = 'zh-CN') => label(taskStatuses, value, locale)
export const roomStatus = (value: number, locale: Locale = 'zh-CN') => label(roomStatuses, value, locale)
export const taskRecordType = (value: number, locale: Locale = 'zh-CN') => label(taskRecords, value, locale)
