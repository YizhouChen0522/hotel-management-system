import { createContext } from 'react'
import type { Locale } from './locale'
import type { MessageKey } from './messages'

export type LocaleContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey) => string
}

export const LocaleContext = createContext<LocaleContextValue | null>(null)
