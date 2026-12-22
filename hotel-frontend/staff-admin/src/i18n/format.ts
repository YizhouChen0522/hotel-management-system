import type { Locale } from './locale'

export function formatMoney(value: number, currency: string, locale: Locale) {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value)
}

export function formatHotelDate(value: string, locale: Locale) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!parts) return value
  const date = new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])))
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date)
}

export function formatHotelDateTime(value: string | null | undefined, locale: Locale) {
  if (!value) return '—'
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!parts) return value
  return locale === 'en'
    ? `${parts[1]}-${parts[2]}-${parts[3]} ${parts[4]}:${parts[5]}`
    : `${parts[1]}年${Number(parts[2])}月${Number(parts[3])}日 ${parts[4]}:${parts[5]}`
}
