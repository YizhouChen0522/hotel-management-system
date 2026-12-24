import { ClientApiError } from '@/lib/api/client-fetch';
import type { Locale } from './locale';
import { businessErrorText } from './business-errors';

const STATUS_FALLBACK_CODES: Record<number, string> = {
  400: 'REQUEST_INVALID',
  401: 'AUTH_UNAUTHORIZED',
  403: 'AUTH_FORBIDDEN',
  404: 'RESOURCE_NOT_FOUND',
  409: 'DATA_CONFLICT',
  429: 'AUTH_RATE_LIMITED_GENERIC',
  500: 'INTERNAL_SERVER_ERROR',
};

export function customerError(reason: unknown, locale: Locale, fallback: string) {
  if (!(reason instanceof ClientApiError)) return fallback;
  const specific = businessErrorText(reason.errorCode, locale, reason.errorParams);
  if (specific) return specific;
  const statusCode = STATUS_FALLBACK_CODES[reason.status];
  if (statusCode) {
    const statusText = businessErrorText(statusCode, locale);
    if (statusText) return statusText;
  }
  return fallback;
}
