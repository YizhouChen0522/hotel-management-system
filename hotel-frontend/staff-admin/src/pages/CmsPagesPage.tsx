import { useTranslation } from 'react-i18next'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import { listBuilderPages, publishBuilderPage, unpublishBuilderPage } from '../features/cms/cms-api'
import { formatHotelDateTime } from '../i18n/format'
import { useLocale } from '../i18n/useLocale'
import { PUBLIC_WEB_BASE_URL } from '../lib/config/public-site'
import type { PageResult } from '../types/cms'
import type { BuilderSummary } from '../types/cms-builder'

const empty: PageResult<BuilderSummary> = {
  items: [], page: 1, pageSize: 20, total: 0, hasNext: false, searchMode: true,
}

export function CmsPagesPage() {
  const { locale } = useLocale()
  const t = useTranslation('common').t
  const [result, setResult] = useState(empty)
  const [query, setQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [confirm, setConfirm] = useState<{ id: number; action: 'publish' | 'unpublish' } | null>(null)

  const load = useCallback(async (page: number, search = appliedQuery) => {
    setLoading(true)
    try {
      setResult(await listBuilderPages(search, page))
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('cms.listError'))
    } finally {
      setLoading(false)
    }
  }, [appliedQuery, t])

  useEffect(() => {
    let active = true
    listBuilderPages(appliedQuery, 1).then((response) => {
      if (!active) return
      setResult(response)
      setError('')
      setLoading(false)
    }).catch((cause: unknown) => {
      if (!active) return
      setError(cause instanceof Error ? cause.message : t('cms.listError'))
      setLoading(false)
    })
    return () => { active = false }
  }, [appliedQuery, t])

  async function changePublication(item: BuilderSummary, action: 'publish' | 'unpublish') {
    setBusyId(item.id)
    setError('')
    try {
      if (action === 'publish') await publishBuilderPage(item.id, item.version)
      else await unpublishBuilderPage(item.id)
      setConfirm(null)
      await load(result.page)
    } catch (cause) {
      await load(result.page)
      setError(cause instanceof Error ? cause.message : t('cms.actionError'))
    } finally {
      setBusyId(null)
    }
  }

  return <section className="cms-pages-home">
    <div className="page-heading">
      <div>
        <p className="kicker">{t('cms.kicker')}</p>
        <h2>{t('cms.heading')}</h2>
        <p>{t('cms.intro')}</p>
      </div>
      <Link className="button-link cms-create-button" to="/cms/addnew">
        <span aria-hidden="true">＋</span> {t('cms.create')}
      </Link>
    </div>

    <form className="filters" onSubmit={(event) => {
      event.preventDefault()
      setAppliedQuery(query.trim())
    }}>
      <label>{t('cms.search')}<input value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder={t('cms.searchPlaceholder')} /></label>
      <button type="submit">{t('cms.query')}</button>
      <button type="button" onClick={() => void load(result.page)}>{t('cms.refresh')}</button>
    </form>

    {error && <p className="error-banner" role="alert">{error}</p>}
    <StatusMessage loading={loading} empty={!loading && !error && result.items.length === 0} />
    {!loading && result.items.length > 0 && <>
      <div className="content-list">
        {result.items.map((item) => <article className="panel content-row" key={item.id}>
          <div className="cms-page-summary">
            <strong>{item.title}{item.titleEn ? ` / ${item.titleEn}` : ''}</strong>
            <p>{item.published ? t('cms.published') : item.status === 'DRAFT' ? t('cms.draft') : t('cms.withdrawn')}
              {item.published && item.status === 'DRAFT' ? ` · ${t('cms.unpublishedDraft')}` : ''}
              {' · '}{t('cms.updated')} {formatHotelDateTime(item.updateTime, locale)}</p>
            <p className="cms-page-path">/dynamic/{item.slug}</p>
          </div>
          <div className="actions">
            <Link className="button-link" to={`/cms/pages/${item.id}`}>{t('cms.edit')}</Link>
            <Link className="button-link" to={`/cms/pages/${item.id}?preview=1`}>{t('cms.preview')}</Link>
            {item.published && <a className="button-link"
              href={`${PUBLIC_WEB_BASE_URL}/dynamic/${encodeURIComponent(item.slug)}`}
              target="_blank" rel="noreferrer">{t('cms.viewSite')}</a>}
            {item.status === 'DRAFT' && <button type="button" disabled={busyId !== null}
              onClick={() => setConfirm({ id: item.id, action: 'publish' })}>{t('cms.publish')}</button>}
            {item.published && <button type="button" disabled={busyId !== null}
              onClick={() => setConfirm({ id: item.id, action: 'unpublish' })}>{t('cms.unpublish')}</button>}
          </div>
          {confirm?.id === item.id && <div className="cms-list-confirm" role="region" aria-label={t('cms.confirmRegion')}>
            <p>{confirm.action === 'publish' ? t('cms.confirmPublish') : t('cms.confirmUnpublish')}</p>
            <div className="actions">
              <button type="button" disabled={busyId !== null}
                onClick={() => void changePublication(item, confirm.action)}>{t('cms.confirm')}</button>
              <button type="button" disabled={busyId !== null} onClick={() => setConfirm(null)}>{t('cms.back')}</button>
            </div>
          </div>}
        </article>)}
      </div>
      <div className="pager">
        <button type="button" disabled={result.page <= 1} onClick={() => void load(result.page - 1)}>{t('cms.previous')}</button>
        <span>{result.page} {t('cms.page')} · {t('cms.total')} {result.total} {t('cms.records')}</span>
        <button type="button" disabled={!result.hasNext} onClick={() => void load(result.page + 1)}>{t('cms.next')}</button>
      </div>
    </>}
  </section>
}
