import { useLocale } from '../i18n/useLocale'

export function StatusMessage({ loading, error, empty }: { loading?: boolean; error?: string; empty?: boolean }) {
  const { t } = useLocale()
  if (loading) return <p className="notice">{t('common.loading')}</p>
  if (error) return <p className="notice error" role="alert">{error}</p>
  if (empty) return <p className="notice">{t('common.empty')}</p>
  return null
}
