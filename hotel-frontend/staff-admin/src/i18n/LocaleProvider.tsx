import { useEffect, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { i18next } from './instance'
import { parseLocale } from './locale'

export function LocaleProvider({ children }: { children: ReactNode }) {
  return <I18nextProvider i18n={i18next}><HtmlLangSync>{children}</HtmlLangSync></I18nextProvider>
}

function HtmlLangSync({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation()
  const locale = parseLocale(i18n.resolvedLanguage)

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  return <>{children}</>
}
