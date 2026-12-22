import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { employeeAction, employees, type Employee, type Page } from '../features/workforce/workforce-api'
import { useEmployeeText } from '../features/workforce/employee-messages'
import { useLocale } from '../i18n/useLocale'

export function EmployeesPage() {
  const { locale } = useLocale()
  const t = useEmployeeText()
  const statusLabel = (value: number) => value === 0 ? t('disabled') : value === 1 ? t('active') : value === 2 ? t('pending') : value === 3 ? t('rejected') : String(value)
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
      .catch((cause: unknown) => { if (active) setError(locale === 'en' ? t('loadFailed') : cause instanceof Error ? cause.message : t('loadFailed')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, reload, locale, t])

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
      setError(locale === 'en' ? t('actionFailed') : cause instanceof Error ? cause.message : t('actionFailed'))
    } finally {
      setBusy(null)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{t('management')}</h1><p>{t('subtitle')}</p></div><button onClick={() => setReload((value) => value + 1)}>{t('refresh')}</button></div>
    <form className="filter-bar" onSubmit={search}>
      <label>{t('searchName')}<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>{t('role')}<select value={role} onChange={(event) => setRole(event.target.value)}><option value="">{t('all')}</option>{['STAFF', 'MANAGER', 'HR_ADMIN', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>{t('status')}<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{t('all')}</option>{[0, 1, 2, 3].map((value) => <option value={value} key={value}>{statusLabel(value)}</option>)}</select></label>
      <button type="submit">{t('search')}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>{t('loading')}</p> : !result?.items.length ? <p className="notice">{t('empty')}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}>
        <div><Link to={`/hr/employees/${item.id}`}><strong>#{item.id} {item.realName || item.username}</strong></Link><p>{item.username} · {item.roles} · {item.departmentName || t('noDepartment')} · {statusLabel(item.status)}</p></div>
        <div className="actions">
          {item.status === 2 && <button disabled={busy !== null} onClick={() => void act(item.id, 'approve')}>{t('approve')}</button>}
          {item.status === 1 && <button disabled={busy !== null} onClick={() => void act(item.id, 'disable')}>{t('disable')}</button>}
          {item.status === 0 && <button disabled={busy !== null} onClick={() => void act(item.id, 'enable')}>{t('enable')}</button>}
        </div>
      </div>)}
      <div className="pager"><span>{t('total')} {result.total} {t('people')} · {t('page')} {result.page}</span><button disabled={filters.page <= 1} onClick={() => setFilters((value) => ({ ...value, page: value.page - 1 }))}>{t('previous')}</button><button disabled={!result.hasNext} onClick={() => setFilters((value) => ({ ...value, page: value.page + 1 }))}>{t('next')}</button></div>
    </>}
  </section>
}
