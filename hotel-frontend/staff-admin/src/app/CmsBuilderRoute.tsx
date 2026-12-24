import { lazy, Suspense } from 'react'
import { useLocation } from 'react-router-dom'
import { useLocale } from '../i18n/useLocale'
import { i18next } from '../i18n/instance'

const CmsPageDetailPage = lazy(() => import('../pages/CmsPageDetailPage')
  .then((module) => ({ default: module.CmsPageDetailPage })))

export function CmsBuilderRoute() {
  const { pathname } = useLocation()
  const { locale } = useLocale()
  return <Suspense fallback={<p>{i18next.t('cms.loadingEditor', { ns: 'common', lng: locale })}</p>}>
    <CmsPageDetailPage key={pathname} />
  </Suspense>
}
