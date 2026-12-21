import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiFetch } from '../lib/api/client'

type SearchType = 'BOOKING' | 'STAY' | 'ROOM'

type SearchMatch = {
  type: SearchType
  id: number
  title: string
  detail: string
  path: string
}

export function StaffSearchPage() {
  const [type, setType] = useState<SearchType>('BOOKING')
  const [value, setValue] = useState('')
  const [match, setMatch] = useState<SearchMatch | null>(null)
  const [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const query = value.trim()
    if (!query) return
    setBusy(true)
    setError('')
    setMatch(null)
    setSearched(false)
    try {
      const params = new URLSearchParams({ type, value: query })
      const result = await apiFetch<SearchMatch | null>(`/api/staff/search?${params}`)
      setMatch(result)
      setSearched(true)
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 403
        ? '当前账号没有前台搜索权限。'
        : cause instanceof Error ? cause.message : '搜索失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading">
      <div>
        <p className="kicker">FRONT DESK · SEARCH</p>
        <h2>精确搜索</h2>
        <p>先选择业务类型，再输入准确的 ID 或房号；数字可能同时属于不同类型。</p>
      </div>
    </div>
    <form className="filter-bar" onSubmit={submit}>
      <label>搜索类型
        <select value={type} onChange={(event) => {
          setType(event.target.value as SearchType)
          setMatch(null)
          setSearched(false)
        }}>
          <option value="BOOKING">Booking ID</option>
          <option value="STAY">Stay ID</option>
          <option value="ROOM">Room Number</option>
        </select>
      </label>
      <label>准确编号
        <input value={value} maxLength={50} required
          inputMode={type === 'ROOM' ? 'text' : 'numeric'}
          placeholder={type === 'ROOM' ? '输入完整房号' : '输入完整数字 ID'}
          onChange={(event) => {
            setValue(event.target.value)
            setMatch(null)
            setSearched(false)
          }} />
      </label>
      <button type="submit" className="primary-button" disabled={busy}>
        {busy ? '查询中…' : '查询'}
      </button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {searched && !match && <p className="notice" role="status">没有找到匹配记录，请核对类型和编号。</p>}
    {match && <div className="panel">
      <h3>{match.title}</h3>
      <p>{match.detail}</p>
      <Link className="text-link" to={match.path}>打开详情</Link>
    </div>}
  </section>
}
