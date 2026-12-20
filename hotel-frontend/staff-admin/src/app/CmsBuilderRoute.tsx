import { lazy, Suspense } from 'react'
import { useLocation } from 'react-router-dom'

const CmsPageDetailPage = lazy(() => import('../pages/CmsPageDetailPage')
  .then((module) => ({ default: module.CmsPageDetailPage })))

export function CmsBuilderRoute() {
  const { pathname } = useLocation()
  return <Suspense fallback={<p>正在加载页面编辑器…</p>}>
    <CmsPageDetailPage key={pathname} />
  </Suspense>
}
