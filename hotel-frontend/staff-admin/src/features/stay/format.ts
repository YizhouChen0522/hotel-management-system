import type { Locale } from '../../i18n/locale'

export function stayStatus(status: number, locale: Locale = 'zh-CN') {
  if (locale === 'en') {
    return status === 1 ? 'In house' : status === 2 ? 'Checked out' : `Unknown (${status})`
  }
  return status === 1 ? '在住' : status === 2 ? '已退房' : `未知 (${status})`
}
