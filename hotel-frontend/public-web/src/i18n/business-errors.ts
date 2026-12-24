import { createTranslator } from 'next-intl';
import type { Locale } from './locale';
import zhMessages from './resources/zh-CN/i18n.business_errors.json';
import enMessages from './resources/en/i18n.business_errors.json';

interface NestedMessages {
  [key: string]: string | NestedMessages;
}

function nest(flat: Record<string, string>): NestedMessages {
  const root: NestedMessages = {};
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split('.');
    let cursor = root;
    for (const part of parts.slice(0, -1)) {
      if (!cursor[part] || typeof cursor[part] === 'string') cursor[part] = {};
      cursor = cursor[part] as NestedMessages;
    }
    cursor[parts[parts.length - 1]] = value;
  }
  return root;
}

const rawByLocale: Record<Locale, Record<string, string>> = {
  'zh-CN': zhMessages as Record<string, string>,
  en: enMessages as Record<string, string>,
};

const translators: Record<Locale, ReturnType<typeof createTranslator>> = {
  'zh-CN': createTranslator({ locale: 'zh-CN', messages: nest(rawByLocale['zh-CN']) }),
  en: createTranslator({ locale: 'en', messages: nest(rawByLocale.en) }),
};

function normalizeParams(
  params: Record<string, unknown> | null | undefined,
  locale: Locale,
): Record<string, string | number | Date> {
  if (!params) return {};
  const result: Record<string, string | number | Date> = {};
  const raw = rawByLocale[locale];
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue;
    if (k === 'field' && typeof v === 'string' && raw[`field.${v}`]) {
      result[k] = raw[`field.${v}`];
    } else if (typeof v === 'string' || typeof v === 'number' || v instanceof Date) {
      result[k] = v;
    } else {
      result[k] = String(v);
    }
  }
  return result;
}

export function businessErrorText(
  code: string | null | undefined,
  locale: Locale,
  params?: Record<string, unknown> | null,
): string | null {
  if (!code) return null;
  const key = `pair.${code}`;
  if (!(key in rawByLocale[locale])) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`Unmapped customer business error code: ${code}`);
    }
    return null;
  }
  return translators[locale](key, normalizeParams(params, locale));
}
