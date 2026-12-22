import { lazy, Suspense } from 'react'
import { useLocation } from 'react-router-dom'
import { useLocale } from '../i18n/useLocale'

const CmsPageDetailPage = lazy(() => import('../pages/CmsPageDetailPage')
  .then((module) => ({ default: module.CmsPageDetailPage })))

export function CmsBuilderRoute() {
  const { pathname } = useLocation()
  const { locale } = useLocale()
  return <Suspense fallback={<p>{locale === 'en' ? 'Loading page editor…' : '正在加载页面编辑器…'}</p>}>
    <CmsPageDetailPage key={pathname} />
  </Suspense>
}
