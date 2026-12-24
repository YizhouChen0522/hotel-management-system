import { useTranslation } from 'react-i18next'

export function StatusMessage({ loading, error, empty }: { loading?: boolean; error?: string; empty?: boolean }) {
  const t = useTranslation('common').t
  if (loading) return <p className="notice">{t('common.loading')}</p>
  if (error) return <p className="notice error" role="alert">{error}</p>
  if (empty) return <p className="notice">{t('common.empty')}</p>
  return null
}
