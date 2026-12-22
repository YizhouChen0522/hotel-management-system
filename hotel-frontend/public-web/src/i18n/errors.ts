import { ClientApiError } from '@/lib/api/client-fetch';
import type { Locale } from './locale';
import { businessErrorText } from './business-errors';

export function customerError(reason: unknown, locale: Locale, fallback: string) {
  if (!(reason instanceof ClientApiError)) return fallback;
  const specific = businessErrorText(reason.errorCode, locale);
  if (specific) return specific;
  if (locale === 'zh-CN') return reason.message || fallback;
  switch (reason.status) {
    case 400:
      return 'The submitted information is invalid. Review the form and try again.';
    case 401:
      return 'Your session has expired. Sign in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested record was not found.';
    case 409:
      return 'This action conflicts with the latest booking state. Refresh and review the details.';
    default:
      return fallback;
  }
}
