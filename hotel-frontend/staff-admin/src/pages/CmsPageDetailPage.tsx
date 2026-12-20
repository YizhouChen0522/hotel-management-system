import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import { BuilderBlockView, BuilderCanvas } from '../features/cms/BuilderCanvas'
import {
  createBuilderDraft, getBuilderPage, listBuilderPages, listBuilderVersions, publishBuilderPage,
  saveBuilderPage, unpublishBuilderPage,
} from '../features/cms/cms-api'
import { ApiError } from '../lib/api/client'
import { PUBLIC_WEB_BASE_URL } from '../lib/config/public-site'
import type { BuilderBlock, BuilderPage, BuilderTheme, BuilderVersion } from '../types/cms-builder'

const themes: { key: BuilderTheme; label: string }[] = [
  { key: 'BUSINESS', label: '简约商务' },
  { key: 'SPRING', label: '春日绿' },
  { key: 'NEW_YEAR', label: '新春红' },
]

function message(cause: unknown) {
  if (cause instanceof ApiError && cause.status === 409) {
    return `${cause.message} 请刷新页面，确认其他编辑者的改动。`
  }
  return cause instanceof Error ? cause.message : '请求失败'
}

export function CmsPageDetailPage() {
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
        if (active) { setError(message(cause)); setLoading(false) }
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
      setNotice('草稿已保存。线上页面仍显示上一次发布的版本。')
    } catch (cause) {
      setError(message(cause))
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
      setNotice('版本已发布；官网按酒店时区的上线和下线时间展示。')
    } catch (cause) {
      setError(message(cause))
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
      setNotice('已撤回该页面所有已发布版本。')
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }

  if (!isNew && (!Number.isInteger(id) || id <= 0)) return <StatusMessage error="页面编号无效" />
  if (loading) return <StatusMessage loading />
  if (!isNew && !page) return <StatusMessage error={error || '页面不存在'} />

  const publicUrl = `${PUBLIC_WEB_BASE_URL}/dynamic/${encodeURIComponent(isNew ? slug : page!.slug)}`
  const hasPublished = versions.some((item) => item.status === 'PUBLISHED')

  return <section className="cms-builder-page">
    <p><Link to="/cms">← 返回官网内容</Link></p>
    <div className="page-heading">
      <div>
        <p className="kicker">官网动态页面 · {isNew ? '新建草稿' : `${page!.status} · v${page!.version}`}</p>
        <h2>{title || (isNew ? '新建页面' : page!.slug)}</h2>
        <p>公开地址：<a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a></p>
      </div>
      <div className="actions">
        <button type="button" onClick={() => setPreview(!preview)}>{preview ? '返回编辑' : '真实页面预览'}</button>
        <button type="button" disabled={busy || !title.trim() || !isNew && !dirty && page!.status === 'DRAFT'} onClick={() => void save()}>
          {busy ? '处理中…' : '保存草稿'}
        </button>
        <button type="button" disabled={busy || isNew || page!.status !== 'DRAFT' || dirty}
          onClick={() => setConfirmPublish(true)}>确认发布</button>
      </div>
    </div>

    {error && <p className="error-banner" role="alert">{error}
      {!isNew && <button onClick={() => void load()}>重新读取</button>}
    </p>}
    {duplicateId && <p><Link to={`/cms/pages/${duplicateId}`}>打开已有同名页面</Link></p>}
    {notice && <p className="success-banner">{notice}</p>}
    {dirty && <p className="warning-banner">有未保存的修改。请先保存草稿，再发布。</p>}
    {page && page.legacySectionCount > 0 && <div className="warning-banner">
      这个页面含有 {page.legacySectionCount} 个旧版内容块。转换为可视化页面会替换旧内容；历史发布版本会保留。
      <label><input type="checkbox" checked={replaceLegacy}
        onChange={(event) => setReplaceLegacy(event.target.checked)} /> 我确认替换旧版内容块</label>
    </div>}

    <div className="panel content-metadata">
      <div className="form-grid">
        <label>页面标题<input value={title} maxLength={200} onChange={(event) => changeTitle(event.target.value)} /></label>
        {isNew && <label>页面地址 /dynamic/<input value={slug} maxLength={120}
          onChange={(event) => {
            setSlugEdited(true)
            setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
            setDirty(true)
          }} /></label>}
        <label>主题<select value={theme} onChange={(event) => {
          setTheme(event.target.value as BuilderTheme); setDirty(true)
        }}>{themes.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <label>上线时间（酒店时区）<input type="datetime-local" value={visibleFrom}
          onChange={(event) => { setVisibleFrom(event.target.value); setDirty(true) }} /></label>
        <label>下线时间（酒店时区）<input type="datetime-local" value={visibleUntil}
          onChange={(event) => { setVisibleUntil(event.target.value); setDirty(true) }} /></label>
      </div>
      <p>页面地址 /dynamic/{isNew ? slug : page!.slug}。地址由数据库保证唯一；若要更新同名内容，请编辑当前页面并发布新版本。</p>
    </div>

    {preview ? <div className={`builder-preview theme-${theme.toLowerCase()}`}>
      <h1>{title}</h1>
      {blocks.map((block) => <BuilderBlockView block={block} key={block.id} />)}
      {blocks.length === 0 && <p>页面还没有内容块。</p>}
    </div> : <BuilderCanvas key={page?.version || 'new'} blocks={blocks} theme={theme} onChange={(next) => {
      if (JSON.stringify(next) !== JSON.stringify(blocks)) {
        setBlocks(next)
        setDirty(true)
      }
    }} />}

    {confirmPublish && <div className="panel cms-publish-confirm" role="region" aria-label="发布确认">
      <h3>确认发布此版本？</h3>
      <p>发布会让新版本按设定时间取代旧版。旧版留在版本记录中，草稿修改此前不会影响线上。</p>
      <div className="actions">
        <button disabled={busy} onClick={() => void publish()}>确认发布 v{page?.version}</button>
        <button disabled={busy} onClick={() => setConfirmPublish(false)}>返回编辑</button>
      </div>
    </div>}

    <div className="panel">
      <h3>版本与发布记录</h3>
      <ul>{versions.map((item) => <li key={item.id}>
        v{item.version} · {item.status} · {item.title}
        {item.publishedAt && ` · 发布于 ${item.publishedAt}`}
      </li>)}</ul>
      {hasPublished && <button className="danger-button" disabled={busy}
        onClick={() => void unpublish()}>撤回所有已发布版本</button>}
    </div>
  </section>
}
