import { displayError } from '../i18n/error-display'
import { useTranslation } from 'react-i18next'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { employeeAction, employees, type Employee, type Page } from '../features/workforce/workforce-api'

import { useLocale } from '../i18n/useLocale'
import { roleLabel, rolesLabel } from '../i18n/business-labels'

export function EmployeesPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.workforce.employee_messages').t
  const statusLabel = (value: number) => value === 0 ? t("pair.disabled") : value === 1 ? t("pair.active") : value === 2 ? t("pair.pending") : value === 3 ? t("pair.rejected") : String(value)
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
      .catch((cause: unknown) => { if (active) setError(displayError(cause, t("pair.loadFailed"), locale)) })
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
      setError(displayError(cause, t("pair.actionFailed"), locale))
    } finally {
      setBusy(null)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{t("pair.management")}</h1><p>{t("pair.subtitle")}</p></div><button onClick={() => setReload((value) => value + 1)}>{t("pair.refresh")}</button></div>
    <form className="filter-bar" onSubmit={search}>
      <label>{t("pair.searchName")}<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>{t("pair.role")}<select value={role} onChange={(event) => setRole(event.target.value)}><option value="">{t("pair.all")}</option>{['STAFF', 'MANAGER', 'HR_ADMIN', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].map((item) => <option key={item} value={item}>{roleLabel(item, locale)}</option>)}</select></label>
      <label>{t("pair.status")}<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{t("pair.all")}</option>{[0, 1, 2, 3].map((value) => <option value={value} key={value}>{statusLabel(value)}</option>)}</select></label>
      <button type="submit">{t("pair.search")}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>{t("pair.loading")}</p> : !result?.items.length ? <p className="notice">{t("pair.empty")}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}>
        <div><Link to={`/hr/employees/${item.id}`}><strong>#{item.id} {item.realName || item.username}</strong></Link><p>{item.username} · {rolesLabel(item.roles, locale)} · {item.departmentName || t("pair.noDepartment")} · {statusLabel(item.status)}</p></div>
        <div className="actions">
          {item.status === 2 && <button disabled={busy !== null} onClick={() => void act(item.id, 'approve')}>{t("pair.approve")}</button>}
          {item.status === 1 && <button disabled={busy !== null} onClick={() => void act(item.id, 'disable')}>{t("pair.disable")}</button>}
          {item.status === 0 && <button disabled={busy !== null} onClick={() => void act(item.id, 'enable')}>{t("pair.enable")}</button>}
        </div>
      </div>)}
      <div className="pager"><span>{t("pair.total")} {result.total} {t("pair.people")} · {t("pair.page")} {result.page}</span><button disabled={filters.page <= 1} onClick={() => setFilters((value) => ({ ...value, page: value.page - 1 }))}>{t("pair.previous")}</button><button disabled={!result.hasNext} onClick={() => setFilters((value) => ({ ...value, page: value.page + 1 }))}>{t("pair.next")}</button></div>
    </>}
  </section>
}
