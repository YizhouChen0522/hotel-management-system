import { useTranslation } from 'react-i18next'
import { useLocale } from './useLocale'

export function LocaleSwitcher() {
  const { locale, setLocale } = useLocale()
  const t = useTranslation('common').t

  return (
    <div className="locale-switcher" role="group" aria-label="Language / 语言">
      <button type="button" aria-pressed={locale === 'zh-CN'} onClick={() => setLocale('zh-CN')}>
        {t('common.chinese')}
      </button>
      <button type="button" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>
        {t('common.english')}
      </button>
    </div>
  )
}
