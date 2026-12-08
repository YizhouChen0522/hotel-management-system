import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { employeeAction, employees, type Employee, type Page } from '../features/workforce/workforce-api'

const statuses: Record<number, string> = { 0: '停用', 1: '在职', 2: '待审批', 3: '已拒绝' }

export function EmployeesPage() {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [filters, setFilters] = useState({ query: '', role: '', status: '', page: 1 })
  const [result, setResult] = useState<Page<Employee> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    employees(filters)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '员工读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, reload])

  function search(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setFilters({ query: query.trim(), role, status, page: 1 })
  }

  async function act(id: number, action: 'approve' | 'reject' | 'disable' | 'enable') {
    if (busy !== null) return
    setBusy(id)
    setError('')
    try {
      await employeeAction(id, action)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '员工操作失败')
    } finally {
      setBusy(null)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>员工管理</h1><p>账号、角色与在职状态</p></div><button onClick={() => setReload((value) => value + 1)}>刷新</button></div>
    <form className="filter-bar" onSubmit={search}>
      <label>搜索姓名或账号<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>角色<select value={role} onChange={(event) => setRole(event.target.value)}><option value="">全部</option>{['STAFF', 'MANAGER', 'HR_ADMIN', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>状态<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">全部</option>{Object.entries(statuses).map(([key, value]) => <option value={key} key={key}>{value}</option>)}</select></label>
      <button type="submit">查询</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>正在读取员工…</p> : !result?.items.length ? <p className="notice">没有符合条件的员工。</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}>
        <div><Link to={`/hr/employees/${item.id}`}><strong>#{item.id} {item.realName || item.username}</strong></Link><p>{item.username} · {item.roles} · {item.departmentName || '未分部门'} · {statuses[item.status] || item.status}</p></div>
        <div className="actions">
          {item.status === 2 && <button disabled={busy !== null} onClick={() => void act(item.id, 'approve')}>审批通过</button>}
          {item.status === 1 && <button disabled={busy !== null} onClick={() => void act(item.id, 'disable')}>停用</button>}
          {item.status === 0 && <button disabled={busy !== null} onClick={() => void act(item.id, 'enable')}>启用</button>}
        </div>
      </div>)}
      <div className="pager"><span>共 {result.total} 人 · 第 {result.page} 页</span><button disabled={filters.page <= 1} onClick={() => setFilters((value) => ({ ...value, page: value.page - 1 }))}>上一页</button><button disabled={!result.hasNext} onClick={() => setFilters((value) => ({ ...value, page: value.page + 1 }))}>下一页</button></div>
    </>}
  </section>
}
