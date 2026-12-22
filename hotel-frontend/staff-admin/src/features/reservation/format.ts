import type { Locale } from '../../i18n/locale'

export function reservationStatus(status: number, locale: Locale = 'zh-CN') {
  const labels = locale === 'en'
    ? { 0: 'Pending', 1: 'Confirmed', 4: 'Cancelled', 5: 'Rejected by hotel', 6: 'No-show' }
    : { 0: '等待确认', 1: '已确认', 4: '已取消', 5: '酒店拒绝', 6: '未到店' }
  return (labels as Record<number, string>)[status] || (locale === 'en' ? `Unknown (${status})` : `未知 (${status})`)
}

export function money(value: number, currency = 'CNY', locale: Locale = 'zh-CN') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value)
}

export function dateTime(value?: string | null, locale: Locale = 'zh-CN') {
  if (!value) return '—'
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!parts) return value
  return locale === 'en'
    ? `${parts[1]}-${parts[2]}-${parts[3]} ${parts[4]}:${parts[5]}`
    : `${parts[1]}年${Number(parts[2])}月${Number(parts[3])}日 ${parts[4]}:${parts[5]}`
}
