import type { Locale } from '../../i18n/locale'

export const roomStatuses = [
  { value: '', label: '全部' },
  { value: '1', label: 'AVAILABLE' },
  { value: '2', label: 'BOOKED' },
  { value: '4', label: 'OCCUPIED' },
  { value: '3', label: 'MAINTENANCE' },
  { value: '0', label: 'DISABLED' },
] as const

export function roomStatusLabel(value: number, locale: Locale = 'zh-CN') {
  const status = roomStatuses.find((item) => item.value === String(value))?.label
  if (status) {
    if (locale === 'en') return status
    return ({ AVAILABLE: '可售', BOOKED: '已预订', OCCUPIED: '入住中', MAINTENANCE: '维修中', DISABLED: '已停用' } as Record<string, string>)[status] || status
  }
  return locale === 'en' ? `Unknown status ${value}` : `未知状态 ${value}`
}
