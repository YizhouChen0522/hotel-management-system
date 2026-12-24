import { ApiError } from '../lib/api/client'
import { businessErrorText } from './business-errors'
import type { Locale } from './locale'

export function displayError(cause: unknown, fallback: string, locale: Locale): string {
  if (cause instanceof ApiError) {
    const translated = businessErrorText(cause.errorCode, locale)
    if (translated) return translated
  }

  // The remaining free-text responses need structured codes from the backend in Phase 3.
  if (locale === 'en') return fallback
  return cause instanceof Error ? cause.message : fallback
}
