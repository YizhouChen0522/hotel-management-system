import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { createCompensation, createPeriod, listPeriods, periodStatus, type PayrollPeriod } from '../features/payroll/payroll-api'
import { employees, type Employee, type Page } from '../features/workforce/workforce-api'
import { dateTime } from '../features/reservation/format'
import { payrollListText } from '../features/payroll/payroll-list-messages'
import { useLocale } from '../i18n/useLocale'

export function PayrollPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => payrollListText(locale, value), [locale])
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('工资批次读取失败')) })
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
      setError(cause instanceof Error ? cause.message : l('员工搜索失败'))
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
      setError(cause instanceof Error ? cause.message : l('工资批次创建失败'))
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
      setNotice(locale === 'en' ? `Compensation version saved for employee #${selected[0]}.` : `员工 #${selected[0]} 的薪酬版本已保存。`)
      setRate('')
      setCompReason('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('薪酬版本保存失败'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{l('工资管理')}</h1><p>{l('工资金额来自后端计算，未获可信出款证明前保持待发放')}</p></div><button onClick={() => setReload((value) => value + 1)}>{l('刷新')}</button></div>
    <div className="filter-bar"><label>{l('批次状态')}<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); setLoading(true) }}><option value="">{l('全部')}</option>{Object.entries(periodStatus).map(([code, label]) => <option key={code} value={code}>{l(label)}</option>)}</select></label></div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading ? <p>{l('正在读取工资批次…')}</p> : !result?.items.length ? <p className="notice">{l('暂无工资批次。')}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}><div><Link to={`/hr/payroll/${item.id}`}><strong>{l('工资批次 #')}{item.id}</strong></Link><p>{dateTime(item.periodStart, locale)} — {dateTime(item.periodEnd, locale)}</p><p>{l(periodStatus[item.status] || String(item.status))} · {item.currency} · {l('创建人 #')}{item.createdBy}</p></div></div>)}
      <div className="pager"><span>{locale === 'en' ? `${result.total} runs · Page ${result.page}` : `共 ${result.total} 批 · 第 ${result.page} 页`}</span><button disabled={page <= 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l('上一页')}</button><button disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l('下一页')}</button></div>
    </>}
    {canManage && <>
      <h2>{l('创建工资批次')}</h2>
      <form className="filter-bar" onSubmit={searchEmployees}><label>{l('查找员工')}<input value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} /></label><button>{l('搜索员工')}</button></form>
      {options.length > 0 && <div className="filter-bar">{options.map((employee) => <label key={employee.id}><input type="checkbox" checked={selected.includes(employee.id)} onChange={() => setSelected((values) => values.includes(employee.id) ? values.filter((id) => id !== employee.id) : [...values, employee.id])} /> #{employee.id} {employee.realName || employee.username}</label>)}</div>}
      <p className="notice">{locale === 'en' ? `${selected.length} employees selected. Enter the period in hotel local time; it must not overlap an open run.` : `已选择 ${selected.length} 名员工。工资周期请按酒店本地时间填写；批次时间与既有未关闭批次不能重叠。`}</p>
      <form className="form-grid" onSubmit={create}>
        <label>{l('周期开始')}<input required type="datetime-local" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label>
        <label>{l('周期结束')}<input required type="datetime-local" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
        <label>{l('币种')}<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} /></label>
        <button disabled={busy || selected.length === 0}>{l('创建批次')}</button>
      </form>
      <h2>{l('新建薪酬版本')}</h2>
      <p className="notice">{l('请在上方只选择一名员工；后端会验证员工状态及薪酬有效期不重叠。')}</p>
      <form className="form-grid" onSubmit={saveCompensation}>
        <label>{l('计薪方式')}<select value={payType} onChange={(event) => setPayType(event.target.value)}><option value="MONTHLY">{l('月薪')}</option><option value="HOURLY">{l('时薪')}</option></select></label>
        <label>{l(payType === 'MONTHLY' ? '基本月薪' : '每小时费率')}<input required type="number" min="0.01" step="0.01" value={rate} onChange={(event) => setRate(event.target.value)} /></label>
        <label>{l('生效日期')}<input required type="date" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label>
        <label>{l('截止日期')}<input type="date" value={effectiveTo} onChange={(event) => setEffectiveTo(event.target.value)} /></label>
        <label>{l('理由')}<textarea required value={compReason} onChange={(event) => setCompReason(event.target.value)} /></label>
        <button disabled={busy || selected.length !== 1}>{l('保存薪酬版本')}</button>
      </form>
    </>}
  </section>
}
