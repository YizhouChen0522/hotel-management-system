'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useLocale as useIntlLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, type Locale } from './locale';
import type { MessageKey } from './keys';

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

// Phase 1 compatibility for existing useLocale() consumers; next-intl owns the language.
export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useIntlLocale() as Locale;
  const translate = useTranslations('common');
  const router = useRouter();

  const setLocale = useCallback((next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    router.refresh();
  }, [router]);

  const t = useCallback((key: MessageKey) => translate(key), [translate]);
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('LocaleProvider is missing');
  return value;
}
