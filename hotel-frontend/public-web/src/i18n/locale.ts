export type Locale = 'zh-CN' | 'en';

export const LOCALE_COOKIE = 'hotel.locale';

export function parseLocale(value: string | null | undefined): Locale {
  return value === 'en' ? 'en' : 'zh-CN';
}
