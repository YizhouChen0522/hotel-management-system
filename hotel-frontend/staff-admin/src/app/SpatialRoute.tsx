import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

const SpatialPage = lazy(() => import('../pages/SpatialPage').then((module) => ({ default: module.SpatialPage })))

export function SpatialRoute() {
  const { t } = useTranslation('features.spatial')
  return <Suspense fallback={<p>{t('loading')}</p>}><SpatialPage /></Suspense>
}

