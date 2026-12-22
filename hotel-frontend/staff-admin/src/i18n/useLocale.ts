import { useContext } from 'react'
import { LocaleContext } from './locale-context'

export function useLocale() {
  const value = useContext(LocaleContext)
  if (!value) throw new Error('LocaleProvider is missing')
  return value
}
