import { ApiError } from '../lib/api/client'
import { businessErrorText } from './business-errors'
import type { Locale } from './locale'

const STATUS_FALLBACK_CODES: Record<number, string> = {
  400: 'REQUEST_INVALID',
  401: 'AUTH_UNAUTHORIZED',
  403: 'AUTH_FORBIDDEN',
  404: 'RESOURCE_NOT_FOUND',
  409: 'DATA_CONFLICT',
  429: 'AUTH_RATE_LIMITED_GENERIC',
  500: 'INTERNAL_SERVER_ERROR',
}

export function displayError(cause: unknown, fallback: string, locale: Locale): string {
  if (cause instanceof ApiError) {
    const translated = businessErrorText(cause.errorCode, locale, cause.errorParams)
    if (translated) return translated
    const statusCode = STATUS_FALLBACK_CODES[cause.status]
    if (statusCode) {
      const statusText = businessErrorText(statusCode, locale)
      if (statusText) return statusText
    }
    return fallback
  }
  return fallback
}
