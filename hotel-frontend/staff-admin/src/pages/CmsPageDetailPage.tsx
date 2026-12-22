import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import { BuilderBlockView, BuilderCanvas } from '../features/cms/BuilderCanvas'
import {
  createBuilderDraft, getBuilderPage, listBuilderPages, listBuilderVersions, publishBuilderPage,
  saveBuilderPage, unpublishBuilderPage,
} from '../features/cms/cms-api'
import { ApiError } from '../lib/api/client'
import { PUBLIC_WEB_BASE_URL } from '../lib/config/public-site'
import { useLocale } from '../i18n/useLocale'
import { builderText, useBuilderText } from '../features/cms/builder-messages'
import type { Locale } from '../i18n/locale'
import { formatHotelDateTime } from '../i18n/format'
import type { BuilderBlock, BuilderPage, BuilderTheme, BuilderVersion } from '../types/cms-builder'

function message(cause: unknown, locale: Locale) {
  if (cause instanceof ApiError && cause.status === 409) {
    return builderText(locale, 'conflict')
  }
  if (locale === 'en') return builderText(locale, 'requestFailed')
  return cause instanceof Error ? cause.message : builderText(locale, 'requestFailed')
}

export function CmsPageDetailPage() {
  const { locale } = useLocale()
  const t = useBuilderText()
  const localeRef = useRef(locale)
  useEffect(() => { localeRef.current = locale }, [locale])
  const id = Number(useParams().id)
  const location = useLocation()
  const navigate = useNavigate()
  const isNew = location.pathname === '/cms/addnew'
  const [page, setPage] = useState<BuilderPage | null>(null)
  const [versions, setVersions] = useState<BuilderVersion[]>([])
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState(() => `page-${crypto.randomUUID().slice(0, 8)}`)
  const [slugEdited, setSlugEdited] = useState(false)
  const [theme, setTheme] = useState<BuilderTheme>('BUSINESS')
  const [visibleFrom, setVisibleFrom] = useState('')
  const [visibleUntil, setVisibleUntil] = useState('')
  const [blocks, setBlocks] = useState<BuilderBlock[]>([])
  const [replaceLegacy, setReplaceLegacy] = useState(false)
  const [preview, setPreview] = useState(() => new URLSearchParams(location.search).has('preview'))
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(!isNew)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dirty, setDirty] = useState(false)
  const [duplicateId, setDuplicateId] = useState<number | null>(null)

  function changeTitle(value: string) {
    setTitle(value)
    setDirty(true)
    if (!isNew || slugEdited) return
    const suggested = value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (suggested) setSlug(suggested)
  }

  const load = useCallback(async () => {
    const [next, history] = await Promise.all([getBuilderPage(id), listBuilderVersions(id)])
    setPage(next)
    setVersions(history)
    setTitle(next.title)
    setTheme(next.themeKey)
    setVisibleFrom(next.visibleFrom?.slice(0, 16) || '')
    setVisibleUntil(next.visibleUntil?.slice(0, 16) || '')
    setBlocks(next.blocks)
    setReplaceLegacy(false)
    setDirty(false)
  }, [id])

  useEffect(() => {
    if (isNew) return
    let active = true
    Promise.all([getBuilderPage(id), listBuilderVersions(id)])
      .then(([next, history]) => {
        if (!active) return
        setPage(next)
        setVersions(history)
        setTitle(next.title)
        setTheme(next.themeKey)
        setVisibleFrom(next.visibleFrom?.slice(0, 16) || '')
        setVisibleUntil(next.visibleUntil?.slice(0, 16) || '')
        setBlocks(next.blocks)
        setLoading(false)
      }).catch((cause: unknown) => {
        if (active) { setError(message(cause, localeRef.current)); setLoading(false) }
      })
    return () => { active = false }
  }, [id, isNew])

  async function save() {
    if (busy || !title.trim()) return
    setBusy(true)
    setError('')
    setDuplicateId(null)
    try {
      if (isNew) {
        const created = await createBuilderDraft({
          slug, locale: 'zh-CN', title: title.trim(), themeKey: theme,
          visibleFrom: visibleFrom || null, visibleUntil: visibleUntil || null, blocks,
        })
        setDirty(false)
        navigate(`/cms/pages/${created.id}`, { replace: true })
        return
      }
      if (!page) return
      await saveBuilderPage(id, {
        title: title.trim(), themeKey: theme, expectedVersion: page.version,
        visibleFrom: visibleFrom || null, visibleUntil: visibleUntil || null,
        replaceLegacy, blocks,
      })
      await load()
      setNotice(t('saved'))
    } catch (cause) {
      setError(message(cause, locale))
      if (isNew && cause instanceof ApiError && cause.status === 409) {
        try {
          const existing = await listBuilderPages(slug, 1)
          setDuplicateId(existing.items.find((item) => item.slug === slug)?.id || null)
        } catch { /* The server's conflict message remains available. */ }
      }
    } finally {
      setBusy(false)
    }
  }

  async function publish() {
    if (!page || busy) return
    setBusy(true)
    setError('')
    try {
      await publishBuilderPage(id, page.version)
      await load()
      setConfirmPublish(false)
      setNotice(t('published'))
    } catch (cause) {
      setError(message(cause, locale))
    } finally {
      setBusy(false)
    }
  }

  async function unpublish() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await unpublishBuilderPage(id)
      await load()
      setNotice(t('unpublished'))
    } catch (cause) {
      setError(message(cause, locale))
    } finally {
      setBusy(false)
    }
  }

  if (!isNew && (!Number.isInteger(id) || id <= 0)) return <StatusMessage error={t('invalidId')} />
  if (loading) return <StatusMessage loading />
  if (!isNew && !page) return <StatusMessage error={error || t('pageMissing')} />

  const publicUrl = `${PUBLIC_WEB_BASE_URL}/dynamic/${encodeURIComponent(isNew ? slug : page!.slug)}`
  const hasPublished = versions.some((item) => item.status === 'PUBLISHED')
  const statusLabel = (status: string) => status === 'DRAFT' ? t('draft') : status === 'PUBLISHED' ? t('publishedStatus') : status === 'UNPUBLISHED' ? t('withdrawn') : status

  return <section className="cms-builder-page">
    <p><Link to="/cms">← {t('back')}</Link></p>
    <div className="page-heading">
      <div>
        <p className="kicker">CMS · {isNew ? t('newDraft') : `${statusLabel(page!.status)} · v${page!.version}`}</p>
        <h2>{title || (isNew ? t('newPage') : page!.slug)}</h2>
        <p>{t('publicUrl')}: <a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a></p>
      </div>
      <div className="actions">
        <button type="button" onClick={() => setPreview(!preview)}>{preview ? t('edit') : t('preview')}</button>
        <button type="button" disabled={busy || !title.trim() || !isNew && !dirty && page!.status === 'DRAFT'} onClick={() => void save()}>
          {busy ? t('processing') : t('save')}
        </button>
        <button type="button" disabled={busy || isNew || page!.status !== 'DRAFT' || dirty}
          onClick={() => setConfirmPublish(true)}>{t('publish')}</button>
      </div>
    </div>

    {error && <p className="error-banner" role="alert">{error}
      {!isNew && <button onClick={() => void load()}>{t('reload')}</button>}
    </p>}
    {duplicateId && <p><Link to={`/cms/pages/${duplicateId}`}>{t('openExisting')}</Link></p>}
    {notice && <p className="success-banner">{notice}</p>}
    {dirty && <p className="warning-banner">{t('unsaved')}</p>}
    {page && page.legacySectionCount > 0 && <div className="warning-banner">
      {locale === 'en' ? `This page contains ${page.legacySectionCount} legacy blocks. Converting it replaces those blocks; published versions remain in history.` : `这个页面含有 ${page.legacySectionCount} 个旧版内容块。转换为可视化页面会替换旧内容；历史发布版本会保留。`}
      <label><input type="checkbox" checked={replaceLegacy}
        onChange={(event) => setReplaceLegacy(event.target.checked)} /> {t('legacyConfirm')}</label>
    </div>}

    <div className="panel content-metadata">
      <div className="form-grid">
        <label>{t('title')}<input value={title} maxLength={200} onChange={(event) => changeTitle(event.target.value)} /></label>
        {isNew && <label>{t('slug')} /dynamic/<input value={slug} maxLength={120}
          onChange={(event) => {
            setSlugEdited(true)
            setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
            setDirty(true)
          }} /></label>}
        <label>{t('theme')}<select value={theme} onChange={(event) => {
          setTheme(event.target.value as BuilderTheme); setDirty(true)
        }}>{([['BUSINESS', 'business'], ['SPRING', 'spring'], ['NEW_YEAR', 'newYear']] as const).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
        <label>{t('starts')}<input type="datetime-local" value={visibleFrom}
          onChange={(event) => { setVisibleFrom(event.target.value); setDirty(true) }} /></label>
        <label>{t('ends')}<input type="datetime-local" value={visibleUntil}
          onChange={(event) => { setVisibleUntil(event.target.value); setDirty(true) }} /></label>
      </div>
      <p>{locale === 'en' ? `Path /dynamic/${isNew ? slug : page!.slug}. Slugs are unique. Edit and publish the existing page to update its content.` : `页面地址 /dynamic/${isNew ? slug : page!.slug}。地址由数据库保证唯一；若要更新同名内容，请编辑当前页面并发布新版本。`}</p>
    </div>

    {preview ? <div className={`builder-preview theme-${theme.toLowerCase()}`}>
      <h1>{title}</h1>
      {blocks.map((block) => <BuilderBlockView block={block} key={block.id} />)}
      {blocks.length === 0 && <p>{t('noBlocks')}</p>}
    </div> : <BuilderCanvas key={page?.version || 'new'} blocks={blocks} theme={theme} onChange={(next) => {
      if (JSON.stringify(next) !== JSON.stringify(blocks)) {
        setBlocks(next)
        setDirty(true)
      }
    }} />}

    {confirmPublish && <div className="panel cms-publish-confirm" role="region" aria-label={t('publishConfirm')}>
      <h3>{t('publishConfirm')}</h3>
      <p>{t('publishExplanation')}</p>
      <div className="actions">
        <button disabled={busy} onClick={() => void publish()}>{t('publish')} v{page?.version}</button>
        <button disabled={busy} onClick={() => setConfirmPublish(false)}>{t('edit')}</button>
      </div>
    </div>}

    <div className="panel">
      <h3>{t('versions')}</h3>
      <ul>{versions.map((item) => <li key={item.id}>
        v{item.version} · {statusLabel(item.status)} · {item.title}
        {item.publishedAt && ` · ${t('publishedAt')} ${formatHotelDateTime(item.publishedAt, locale)}`}
      </li>)}</ul>
      {hasPublished && <button className="danger-button" disabled={busy}
        onClick={() => void unpublish()}>{t('unpublish')}</button>}
    </div>
  </section>
}
