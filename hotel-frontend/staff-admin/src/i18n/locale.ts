export type Locale = 'zh-CN' | 'en'

export const LOCALE_COOKIE = 'hotel.locale'

export function parseLocale(value: string | undefined | null): Locale {
  return value === 'en' ? 'en' : 'zh-CN'
}

export function readLocale(): Locale {
  if (typeof document === 'undefined') return 'zh-CN'
  const match = document.cookie.match(/(?:^|;\s*)hotel\.locale=([^;]*)/)
  return parseLocale(match ? decodeURIComponent(match[1]) : null)
}

export function saveLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`
  document.documentElement.lang = locale
}
