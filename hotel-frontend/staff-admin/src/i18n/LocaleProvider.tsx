import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { saveLocale, type Locale } from './locale'
import { type MessageKey } from './keys'
import { LocaleContext, type LocaleContextValue } from './locale-context'
import { i18next } from './instance'

export function LocaleProvider({ children }: { children: ReactNode }) {
  return <I18nextProvider i18n={i18next}><LocaleAdapter>{children}</LocaleAdapter></I18nextProvider>
}

// Phase 1 compatibility for existing useLocale() consumers; i18next owns the language.
function LocaleAdapter({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation()
  const locale: Locale = i18n.resolvedLanguage === 'en' ? 'en' : 'zh-CN'

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    saveLocale(next)
    void i18n.changeLanguage(next)
  }, [i18n])

  const t = useCallback((key: MessageKey) => i18n.t(key, { ns: 'common' }), [i18n])
  const value: LocaleContextValue = useMemo(() => ({
    locale,
    setLocale,
    t,
  }), [locale, setLocale, t])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
