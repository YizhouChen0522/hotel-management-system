import { i18next } from '../../i18n/instance'
import type { Locale } from '../../i18n/locale'

export const roomStatuses = [
  { value: '' },
  { value: '1' },
  { value: '2' },
  { value: '4' },
  { value: '3' },
  { value: '0' },
] as const

const statusKeys: Record<number, string> = {
  0: 'room.disabled',
  1: 'room.available',
  2: 'room.booked',
  3: 'room.maintenance',
  4: 'room.occupied',
}

export function roomStatusLabel(value: number, locale: Locale = 'zh-CN') {
  const key = statusKeys[value]
  if (key) return i18next.t(key, { ns: 'common', lng: locale })

  if (import.meta.env.DEV) console.warn(`Unmapped room status: ${value}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value })
}
