import type { Locale } from '../../i18n/locale'
import { i18next } from '../../i18n/instance'

export function stayStatus(status: number, locale: Locale = 'zh-CN') {
  if (status === 1) return i18next.t('stay.inHouse', { ns: 'common', lng: locale })
  if (status === 2) return i18next.t('stay.checkedOut', { ns: 'common', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped stay status: ${status}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value: status })
}
