import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { readLocale } from './locale'

const files = import.meta.glob('./resources/{zh-CN,en}/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Record<string, string>>

const resources: Record<string, Record<string, Record<string, string>>> = {
  'zh-CN': {},
  en: {},
}

for (const [path, messages] of Object.entries(files)) {
  const match = path.match(/resources\/(zh-CN|en)\/([^/]+)\.json$/)
  if (match) resources[match[1]][match[2]] = messages
}

void i18next.use(initReactI18next).init({
  lng: readLocale(),
  supportedLngs: ['zh-CN', 'en'],
  fallbackLng: false,
  defaultNS: 'common',
  keySeparator: false,
  resources,
  interpolation: { escapeValue: false },
  initAsync: false,
  saveMissing: import.meta.env.DEV,
  missingKeyHandler: (_languages, namespace, key) => {
    console.warn(`Missing translation: ${namespace}:${key}`)
  },
})

export { i18next }
