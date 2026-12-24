import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { createCompensation, createPeriod, listPeriods, periodStatus, type PayrollPeriod } from '../features/payroll/payroll-api'
import { employees, type Employee, type Page } from '../features/workforce/workforce-api'
import { dateTime } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'

export function PayrollPage() {
  const { locale } = useLocale()
  const l = useCallback((key: string) => i18next.t(key, { ns: 'features.payroll.payroll_list_messages', lng: locale }), [locale])
  const navigate = useNavigate()
  const { session } = useAuth()
  const canManage = session?.roles.some((role) => ['HR_ADMIN', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<PayrollPeriod> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [employeeQuery, setEmployeeQuery] = useState('')
  const [options, setOptions] = useState<Employee[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')
  const [currency, setCurrency] = useState('CNY')
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())
  const [payType, setPayType] = useState('MONTHLY')
  const [rate, setRate] = useState('')
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [effectiveTo, setEffectiveTo] = useState('')
  const [compReason, setCompReason] = useState('')

  useEffect(() => {
    let active = true
    listPeriods(page, status)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.payroll.runs")) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, status, reload, l])

  async function searchEmployees(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      const value = await employees({ query: employeeQuery.trim(), role: '', status: '1', page: 1 })
      setOptions(value.items)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.could.not.search.employees"))
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    if (busy || selected.length === 0) return
    setBusy(true)
    setError('')
    try {
      const period = await createPeriod({ periodStart, periodEnd, currency, employeeIds: selected, requestKey })
      setRequestKey(crypto.randomUUID())
      navigate(`/hr/payroll/${period.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.could.not.create.payroll.run"))
    } finally {
      setBusy(false)
    }
  }

  async function saveCompensation(event: FormEvent) {
    event.preventDefault()
    if (busy || selected.length !== 1) return
    setBusy(true)
    setError('')
    try {
      await createCompensation({
        employeeId: selected[0], payType, currency,
        baseAmount: payType === 'MONTHLY' ? Number(rate) : undefined,
        hourlyRate: payType === 'HOURLY' ? Number(rate) : undefined,
        effectiveFrom, effectiveTo: effectiveTo || undefined,
        reason: compReason.trim(),
      })
      setNotice(i18next.t('payroll.compensationSaved', { ns: 'common', lng: locale, employeeId: selected[0] }))
      setRate('')
      setCompReason('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.could.not.save.compensation.version"))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{l("copy.payroll.management")}</h1><p>{l("payroll.trustedPaymentGuidance")}</p></div><button onClick={() => setReload((value) => value + 1)}>{l("copy.refresh")}</button></div>
    <div className="filter-bar"><label>{l("copy.run.status")}<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); setLoading(true) }}><option value="">{l("copy.all")}</option>{Object.entries(periodStatus).map(([code, label]) => <option key={code} value={code}>{l(label)}</option>)}</select></label></div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading ? <p>{l("copy.loading.payroll.runs")}</p> : !result?.items.length ? <p className="notice">{l("copy.no.payroll.runs")}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}><div><Link to={`/hr/payroll/${item.id}`}><strong>{l("copy.payroll.run")}{item.id}</strong></Link><p>{dateTime(item.periodStart, locale)} — {dateTime(item.periodEnd, locale)}</p><p>{l(periodStatus[item.status] || String(item.status))} · {item.currency} · {l("copy.created.by")}{item.createdBy}</p></div></div>)}
      <div className="pager"><span>{i18next.t('payroll.runsPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</span><button disabled={page <= 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l("copy.previous")}</button><button disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l("copy.next")}</button></div>
    </>}
    {canManage && <>
      <h2>{l("copy.create.payroll.run")}</h2>
      <form className="filter-bar" onSubmit={searchEmployees}><label>{l("copy.find.employees")}<input value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} /></label><button>{l("copy.search.employees")}</button></form>
      {options.length > 0 && <div className="filter-bar">{options.map((employee) => <label key={employee.id}><input type="checkbox" checked={selected.includes(employee.id)} onChange={() => setSelected((values) => values.includes(employee.id) ? values.filter((id) => id !== employee.id) : [...values, employee.id])} /> #{employee.id} {employee.realName || employee.username}</label>)}</div>}
      <p className="notice">{i18next.t('payroll.selectedEmployees', { ns: 'common', lng: locale, count: selected.length })}</p>
      <form className="form-grid" onSubmit={create}>
        <label>{l("copy.period.start")}<input required type="datetime-local" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label>
        <label>{l("copy.period.end")}<input required type="datetime-local" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
        <label>{l("copy.currency")}<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} /></label>
        <button disabled={busy || selected.length === 0}>{l("copy.create.run")}</button>
      </form>
      <h2>{l("copy.new.compensation.version")}</h2>
      <p className="notice">{l("payroll.singleEmployeeGuidance")}</p>
      <form className="form-grid" onSubmit={saveCompensation}>
        <label>{l("copy.pay.type")}<select value={payType} onChange={(event) => setPayType(event.target.value)}><option value="MONTHLY">{l("copy.monthly")}</option><option value="HOURLY">{l("copy.hourly")}</option></select></label>
        <label>{l(payType === 'MONTHLY' ? "copy.base.monthly.salary" : "copy.hourly.rate")}<input required type="number" min="0.01" step="0.01" value={rate} onChange={(event) => setRate(event.target.value)} /></label>
        <label>{l("copy.effective.date")}<input required type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
        <label>{l("copy.end.date")}<input type="date" value={effectiveTo} onChange={(event) => setEffectiveTo(event.target.value)} /></label>
        <label>{l("copy.reason")}<textarea required value={compReason} onChange={(event) => setCompReason(event.target.value)} /></label>
        <button disabled={busy || selected.length !== 1}>{l("copy.save.compensation.version")}</button>
      </form>
    </>}
  </section>
}
