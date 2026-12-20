import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import { listBuilderPages, publishBuilderPage, unpublishBuilderPage } from '../features/cms/cms-api'
import { dateTime } from '../features/reservation/format'
import { PUBLIC_WEB_BASE_URL } from '../lib/config/public-site'
import type { PageResult } from '../types/cms'
import type { BuilderSummary } from '../types/cms-builder'

const empty: PageResult<BuilderSummary> = {
  items: [], page: 1, pageSize: 20, total: 0, hasNext: false, searchMode: true,
}

export function CmsPagesPage() {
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
      setError(cause instanceof Error ? cause.message : '页面列表读取失败')
    } finally {
      setLoading(false)
    }
  }, [appliedQuery])

  useEffect(() => {
    let active = true
    listBuilderPages(appliedQuery, 1).then((response) => {
      if (!active) return
      setResult(response)
      setError('')
      setLoading(false)
    }).catch((cause: unknown) => {
      if (!active) return
      setError(cause instanceof Error ? cause.message : '页面列表读取失败')
      setLoading(false)
    })
    return () => { active = false }
  }, [appliedQuery])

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
      setError(cause instanceof Error ? cause.message : '操作失败，请刷新后重试')
    } finally {
      setBusyId(null)
    }
  }

  return <section className="cms-pages-home">
    <div className="page-heading">
      <div>
        <p className="kicker">官网动态页面</p>
        <h2>官网内容 CMS</h2>
        <p>在这里制作、预览和发布顾客能看到的动态页面。</p>
      </div>
      <Link className="button-link cms-create-button" to="/cms/addnew">
        <span aria-hidden="true">＋</span> 添加新网页
      </Link>
    </div>

    <form className="filters" onSubmit={(event) => {
      event.preventDefault()
      setAppliedQuery(query.trim())
    }}>
      <label>搜索页面<input value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder="输入标题或页面地址" /></label>
      <button type="submit">查询</button>
      <button type="button" onClick={() => void load(result.page)}>刷新</button>
    </form>

    {error && <p className="error-banner" role="alert">{error}</p>}
    <StatusMessage loading={loading} empty={!loading && !error && result.items.length === 0} />
    {!loading && result.items.length > 0 && <>
      <div className="content-list">
        {result.items.map((item) => <article className="panel content-row" key={item.id}>
          <div className="cms-page-summary">
            <strong>{item.title}</strong>
            <p>{item.published ? '已发布' : item.status === 'DRAFT' ? '草稿' : '已撤回'}
              {item.published && item.status === 'DRAFT' ? ' · 有未发布草稿' : ''}
              {' · '}最近更新 {dateTime(item.updateTime)}</p>
            <p className="cms-page-path">/dynamic/{item.slug}</p>
          </div>
          <div className="actions">
            <Link className="button-link" to={`/cms/pages/${item.id}`}>编辑</Link>
            <Link className="button-link" to={`/cms/pages/${item.id}?preview=1`}>预览草稿</Link>
            {item.published && <a className="button-link"
              href={`${PUBLIC_WEB_BASE_URL}/dynamic/${encodeURIComponent(item.slug)}`}
              target="_blank" rel="noreferrer">查看官网</a>}
            {item.status === 'DRAFT' && <button type="button" disabled={busyId !== null}
              onClick={() => setConfirm({ id: item.id, action: 'publish' })}>发布</button>}
            {item.published && <button type="button" disabled={busyId !== null}
              onClick={() => setConfirm({ id: item.id, action: 'unpublish' })}>撤回</button>}
          </div>
          {confirm?.id === item.id && <div className="cms-list-confirm" role="region" aria-label="页面操作确认">
            <p>{confirm.action === 'publish' ? '确认发布当前保存的草稿？' : '确认撤回该页面？顾客将无法继续访问。'}</p>
            <div className="actions">
              <button type="button" disabled={busyId !== null}
                onClick={() => void changePublication(item, confirm.action)}>确认</button>
              <button type="button" disabled={busyId !== null} onClick={() => setConfirm(null)}>返回</button>
            </div>
          </div>}
        </article>)}
      </div>
      <div className="pager">
        <button type="button" disabled={result.page <= 1} onClick={() => void load(result.page - 1)}>上一页</button>
        <span>第 {result.page} 页 · 共 {result.total} 条</span>
        <button type="button" disabled={!result.hasNext} onClick={() => void load(result.page + 1)}>下一页</button>
      </div>
    </>}
  </section>
}
