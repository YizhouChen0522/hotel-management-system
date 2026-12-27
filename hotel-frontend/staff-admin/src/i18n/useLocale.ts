import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { parseLocale, saveLocale, type Locale } from './locale'

export function useLocale() {
  const { i18n } = useTranslation()
  const locale: Locale = parseLocale(i18n.resolvedLanguage)
  const setLocale = useCallback((next: Locale) => {
    saveLocale(next)
    void i18n.changeLanguage(next)
  }, [i18n])
  return { locale, setLocale }
}
