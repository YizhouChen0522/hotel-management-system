import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { addAdjustment, getPayment, getPayslip, getPeriod, listAdjustments, payCash, payslipStatus, type PayrollAdjustment, type PayrollPayment, type PayrollPeriod, type Payslip } from '../features/payroll/payroll-api'
import { useCashPostingReadiness } from '../features/finance/use-cash-posting-readiness'
import { dateTime, money } from '../features/reservation/format'
import { payTypeLabel, payrollAdjustmentLabel, payrollBlockedReasonLabel, payrollDirectionLabel } from '../i18n/business-labels'
import { displayError } from '../i18n/error-display'

export function PayslipDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((key: string) => i18next.t(key, { ns: 'i18n.remaining_page_copy', lng: locale }), [locale])
  const id = Number(useParams().id)
  const { session } = useAuth()
  const canAdjust = session?.roles.some((role) => ['HR_ADMIN', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canPay = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const [slip, setSlip] = useState<Payslip | null>(null)
  const [period, setPeriod] = useState<PayrollPeriod | null>(null)
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([])
  const [payment, setPayment] = useState<PayrollPayment | null>(null)
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [type, setType] = useState('BONUS')
  const [direction, setDirection] = useState('ADD')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [adjustmentKey, setAdjustmentKey] = useState(() => crypto.randomUUID())
  const [payKey, setPayKey] = useState(() => crypto.randomUUID())
  const [confirmPay, setConfirmPay] = useState(false)
  const cash = useCashPostingReadiness(reload, Boolean(canPay))

  useEffect(() => {
    let active = true
    getPayslip(id)
      .then(async (record) => {
        const [items, paid, run] = await Promise.all([
          listAdjustments(id),
          getPayment(id),
          session?.roles.some((role) => ['HR_ADMIN', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
            ? getPeriod(record.payrollPeriodId)
            : Promise.resolve(null),
        ])
        if (active) {
          setSlip(record)
          setAdjustments(items)
          setPayment(paid)
          setPeriod(run)
          setError('')
        }
      })
      .catch((cause: unknown) => { if (active) setError(displayError(cause, l("copy.could.not.load.payslip"), locale)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, reload, session?.roles, l, locale])

  async function saveAdjustment(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await addAdjustment(id, { type, direction, amount: Number(amount), reason: reason.trim(), requestKey: adjustmentKey })
      setNotice(l("copy.adjustment.recorded.return.to.the.run.recalculate.then.review"))
      setAdjustmentKey(crypto.randomUUID())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(displayError(cause, l("copy.payroll.adjustment.failed"), locale))
    } finally {
      setBusy(false)
    }
  }

  async function submitCashPayment() {
    if (busy || !confirmPay) return
    setBusy(true)
    setError('')
    try {
      await payCash(id, payKey)
      setNotice(l("copy.cash.payout.posted.the.page.has.reloaded.server.facts"))
      setPayKey(crypto.randomUUID())
      setConfirmPay(false)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(displayError(cause, l("copy.cash.payout.failed"), locale))
    } finally {
      setBusy(false)
    }
  }

  const cashReady = slip && cash.shiftId !== null && cash.currency === slip.currency
    && cash.expected !== null && cash.expected >= slip.netPay

  return <section className="panel">
    <p><Link to={slip ? `/hr/payroll/${slip.payrollPeriodId}` : '/hr/payroll'}>{l("copy.payroll.runs")}</Link></p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading ? <p>{l("copy.loading.payslip")}</p> : slip && <>
      <div className="page-heading"><div><h1>{l("copy.payslip")}{slip.id}</h1><p>{l("copy.employee")}{slip.employeeId} · {l(payslipStatus[slip.status] || String(slip.status))}</p></div><button onClick={() => setReload((value) => value + 1)}>{l("copy.refresh")}</button></div>
      {slip.blockedReason && <p className="error-banner">{l("copy.calculation.blocked")}{payrollBlockedReasonLabel(slip.blockedReason, locale)}</p>}
      {slip.sourceChangeDetected && <p className="warning-banner">{l("copy.payroll.sourceChangedBlocker")}</p>}
      <div className="form-grid">
        <p>{l("copy.pay.type")}{slip.payType ? payTypeLabel(slip.payType, locale) : l("copy.pending")} · {l("copy.rate.snapshot")}{slip.rateSnapshot === null ? '—' : money(slip.rateSnapshot, slip.currency, locale)}</p>
        <p>{l("copy.base.pay")}{money(slip.basePay, slip.currency, locale)}</p>
        <p>{l("copy.attendance.pay")}{money(slip.attendanceBasedPay, slip.currency, locale)} · {l("copy.worked")} {slip.workedMinutes} {l("copy.minutes")}</p>
        <p>{l("copy.paid.leave.pay")}{money(slip.paidLeavePay, slip.currency, locale)} · {l("copy.quantity")} {slip.paidLeaveAmount}</p>
        <p>{l("copy.unpaid.leave.deduction")}{money(slip.unpaidLeaveDeduction, slip.currency, locale)} · {l("copy.quantity")} {slip.unpaidLeaveAmount}</p>
        <p>{l("copy.allowances")}{money(slip.allowances, slip.currency, locale)} · {l("copy.bonuses")}{money(slip.bonuses, slip.currency, locale)}</p>
        <p>{l("copy.manual.deductions")}{money(slip.manualDeductions, slip.currency, locale)} · {l("copy.other.adjustments")}{money(slip.otherAdjustments, slip.currency, locale)}</p>
        <p>{l("copy.gross.label")}{money(slip.grossPay, slip.currency, locale)} · {l("copy.deductions")}{money(slip.totalDeductions, slip.currency, locale)}</p>
        <p><strong>{l("copy.net.label")}{money(slip.netPay, slip.currency, locale)}</strong></p>
        <p>{l("copy.attendance.records")} {slip.attendanceSessionCount} · {l("copy.anomalies")} {slip.attendanceAnomalyCount} · {l("copy.corrections")} {slip.correctionFactCount}</p>
        <p>{l("copy.calculated.label")}{dateTime(slip.calculatedAt, locale)} · {l("copy.approved")}{dateTime(slip.approvedAt, locale)} · {l("copy.paid.label")}{dateTime(slip.paidAt, locale)}</p>
      </div>
      <h2>{l("copy.adjustments")}</h2>
      {!adjustments.length ? <p className="notice">{l("copy.no.manual.adjustments")}</p> : adjustments.map((item) => <div className="record-row" key={item.id}><div><strong>{payrollAdjustmentLabel(item.adjustmentType, locale)} · {payrollDirectionLabel(item.direction, locale)} {money(item.amount, slip.currency, locale)}</strong><p>{item.reason} · {l("copy.operator")}{item.createdBy} · {dateTime(item.createTime, locale)}</p></div></div>)}
      {canAdjust && slip.status <= 1 && <form className="form-grid" onSubmit={saveAdjustment}>
        <label>{l("copy.adjustment.type")}<select value={type} onChange={(event) => setType(event.target.value)}>{['BONUS', 'ALLOWANCE', 'DEDUCTION', 'REIMBURSEMENT', 'OTHER'].map((item) => <option key={item} value={item}>{payrollAdjustmentLabel(item, locale)}</option>)}</select></label>
        <label>{l("copy.direction")}<select value={direction} onChange={(event) => setDirection(event.target.value)}><option value="ADD">{l("copy.increase")}</option><option value="DEDUCT">{l("copy.deduction")}</option></select></label>
        <label>{l("copy.amount")}<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label>{l("copy.reason")}<textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button disabled={busy}>{l("copy.record.adjustment")}</button>
      </form>}
      <h2>{l("copy.payment.evidence")}</h2>
      {payment ? <div className="record-row"><div><strong>{l("copy.cash.payout")}{payment.id} · {money(payment.amount, slip.currency, locale)}</strong><p>{l("copy.business.date")} {payment.postingBusinessDate} · {dateTime(payment.paidAt, locale)}</p><p><Link to={`/finance/expenses/${payment.expenseId}`}>{l("copy.related.expense")}{payment.expenseId}</Link></p></div></div> : <p className="notice">{l("copy.payroll.disbursementUnavailable")}</p>}
      {canPay && slip.status === 2 && period?.approvedBy === session?.user.id &&
        <p className="notice">{l("copy.you.approved.this.run.another.authorized.employee.must.pay.it")}</p>}
      {canPay && slip.status === 2 && period?.approvedBy !== session?.user.id && <div className="warning-banner">
        <p>{l("copy.payroll.cashPayoutRequirements")}</p>
        {cash.error && <p>{cash.error}</p>}
        <p>{cash.loading
          ? i18next.t('payroll.checkingShift', { ns: 'common', lng: locale })
          : cashReady
            ? i18next.t('payroll.cashShift', { ns: 'common', lng: locale, id: cash.shiftId, amount: money(cash.expected!, slip.currency, locale) })
            : <>{l("copy.cash.payment.conditions.are.not.met")}<Link to="/cashier">{l("copy.open.cashier.shifts")}</Link></>}</p>
        {!confirmPay ? <button disabled={!cashReady || busy} onClick={() => setConfirmPay(true)}>{l("copy.review.cash.payment")}</button> : <div className="actions"><button disabled={busy} onClick={() => void submitCashPayment()}>{l("copy.confirm.actual.cash.payout")}</button><button disabled={busy} onClick={() => setConfirmPay(false)}>{l("copy.back")}</button></div>}
      </div>}
    </>}
  </section>
}
