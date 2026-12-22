import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { readLocale, saveLocale, type Locale } from './locale'
import { messages, type MessageKey } from './messages'
import { LocaleContext, type LocaleContextValue } from './locale-context'

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setCurrentLocale] = useState<Locale>(readLocale)

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    saveLocale(next)
    setCurrentLocale(next)
  }, [])

  const t = useCallback((key: MessageKey) => messages[locale][key], [locale])
  const value: LocaleContextValue = useMemo(() => ({
    locale,
    setLocale,
    t,
  }), [locale, setLocale, t])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
