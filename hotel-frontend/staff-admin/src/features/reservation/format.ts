import type { Locale } from '../../i18n/locale'
import { i18next } from '../../i18n/instance'

export function reservationStatus(status: number, locale: Locale = 'zh-CN') {
  const keys: Record<number, string> = {
    0: 'reservation.pending',
    1: 'reservation.confirmed',
    4: 'reservation.cancelled',
    5: 'reservation.rejected',
    6: 'reservation.noShow',
  }
  const key = keys[status]
  if (key) return i18next.t(key, { ns: 'common', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped reservation status: ${status}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value: status })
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
