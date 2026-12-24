import { i18next } from './instance'
import type { Locale } from './locale'

function localizeParams(params: Record<string, unknown> | null | undefined, locale: Locale): Record<string, unknown> {
  if (!params) return {}
  const resolved: Record<string, unknown> = { ...params }
  if (typeof params.field === 'string') {
    const fieldKey = `field.${params.field}`
    if (i18next.exists(fieldKey, { ns: 'i18n.business_errors', lng: locale })) {
      resolved.field = i18next.t(fieldKey, { ns: 'i18n.business_errors', lng: locale })
    }
  }
  return resolved
}

export function businessErrorText(
  code: string | null | undefined,
  locale: Locale,
  params?: Record<string, unknown> | null,
): string | null {
  if (!code) return null
  const key = `pair.${code}`
  if (i18next.exists(key, { ns: 'i18n.business_errors', lng: locale })) {
    return i18next.t(key, { ns: 'i18n.business_errors', lng: locale, ...localizeParams(params, locale) })
  }
  if (import.meta.env.DEV) {
    console.warn(`Unmapped business error code: ${code}`)
  }
  return null
}
