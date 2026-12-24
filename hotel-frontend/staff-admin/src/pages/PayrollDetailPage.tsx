import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'
import { payrollBlockedReasonLabel, payrollEventLabel } from '../i18n/business-labels'
import { displayError } from '../i18n/error-display'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { getPeriod, listHistory, listPayslips, periodAction, periodStatus, payslipStatus, type PayrollAction, type PayrollPeriod, type Payslip } from '../features/payroll/payroll-api'
import type { Page } from '../features/workforce/workforce-api'
import { dateTime, money } from '../features/reservation/format'

export function PayrollDetailPage() {
  const { locale } = useLocale()
  const l = (key: string) => i18next.t(key, { ns: 'i18n.remaining_page_copy', lng: locale })
  const id = Number(useParams().id)
  const { session } = useAuth()
  const canCalculate = session?.roles.some((role) => ['HR_ADMIN', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canApprove = session?.roles.some((role) => ['OWNER', 'SUPER_ADMIN'].includes(role))
  const [period, setPeriod] = useState<PayrollPeriod | null>(null)
  const [slips, setSlips] = useState<Page<Payslip> | null>(null)
  const [history, setHistory] = useState<Page<PayrollAction> | null>(null)
  const [slipPage, setSlipPage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'calculate' | 'approve' | 'close' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getPeriod(id), listPayslips(id, slipPage), listHistory(id, historyPage)])
      .then(([run, rows, events]) => {
        if (active) { setPeriod(run); setSlips(rows); setHistory(events); setError('') }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(displayError(cause, i18next.t('copy.could.not.load.payroll.run', {
            ns: 'i18n.remaining_page_copy',
            lng: locale,
          }), locale))
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, slipPage, historyPage, reload, locale])

  async function act() {
    if (!confirm || busy) return
    setBusy(true)
    setError('')
    try {
      await periodAction(id, confirm)
      setConfirm(null)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(displayError(cause, l("copy.payroll.action.failed"), locale))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <p><Link to="/hr/payroll">{l("copy.payroll.runs")}</Link></p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>{l("copy.loading.payroll.run")}</p> : period && <>
      <div className="page-heading"><div><h1>{i18next.t('payroll.runTitle', { ns: 'common', lng: locale, id: period.id })}</h1><p>{l(periodStatus[period.status] || String(period.status))} · {period.currency}</p></div><button onClick={() => setReload((value) => value + 1)}>{l("copy.refresh")}</button></div>
      <div className="form-grid"><p>{l("copy.period")}{dateTime(period.periodStart, locale)} — {dateTime(period.periodEnd, locale)}</p><p>{l("copy.calculation.policy")}{period.policyId ? `#${period.policyId}` : l("copy.not.assigned")}</p><p>{l("copy.created.by")}#{period.createdBy}</p><p>{l("copy.approved.by")}{period.approvedBy ? `#${period.approvedBy}` : l("copy.pending.approval")}</p><p>{l("copy.approved.at")}{dateTime(period.approvedAt, locale)}</p><p>{l("copy.paid.at")}{dateTime(period.paidAt, locale)}</p></div>
      <div className="actions">
        {canCalculate && period.status <= 1 && <button disabled={busy} onClick={() => setConfirm('calculate')}>{l("copy.recalculate")}</button>}
        {canApprove && period.status === 1 && period.createdBy !== session?.user.id && <button disabled={busy} onClick={() => setConfirm('approve')}>{l("copy.approve.run")}</button>}
        {canApprove && period.status === 3 && <button disabled={busy} onClick={() => setConfirm('close')}>{l("copy.close.run")}</button>}
      </div>
      {confirm && <div className="warning-banner"><p>{l("copy.confirm")}{l(confirm === 'calculate' ? "copy.calculate" : confirm === 'approve' ? "copy.approve" : "copy.close")}{l("copy.the.server.will.recheck.run.status.and.permissions")}</p><div className="actions"><button disabled={busy} onClick={() => void act()}>{l("copy.confirm.action")}</button><button disabled={busy} onClick={() => setConfirm(null)}>{l("copy.back")}</button></div></div>}
      <h2>{l("copy.payslips")}</h2>
      {!slips?.items.length ? <p className="notice">{l("copy.this.run.has.no.payslips.calculate.it.first")}</p> : <>
        {slips.items.map((slip) => <div className="record-row" key={slip.id}><div><Link to={`/hr/payroll/payslips/${slip.id}`}><strong>{l("copy.payslip")}{slip.id} · {l("copy.employee")}{slip.employeeId}</strong></Link><p>{l(payslipStatus[slip.status] || String(slip.status))} · {l("copy.gross")} {money(slip.grossPay, slip.currency, locale)} · {l("copy.net")} {money(slip.netPay, slip.currency, locale)}</p>{slip.blockedReason && <p className="error-banner">{l("copy.blocked.label")}{payrollBlockedReasonLabel(slip.blockedReason, locale)}</p>}{slip.sourceChangeDetected && <p className="warning-banner">{l("copy.attendance.or.leave.changed.after.approval.manual.review.is.required")}</p>}</div></div>)}
        <div className="pager"><span>{i18next.t('payroll.payslipsPage', { ns: 'common', lng: locale, count: slips.total, page: slips.page })}</span><button disabled={slipPage <= 1} onClick={() => setSlipPage(slipPage - 1)}>{l("copy.previous")}</button><button disabled={!slips.hasNext} onClick={() => setSlipPage(slipPage + 1)}>{l("copy.next")}</button></div>
      </>}
      <h2>{l("copy.action.history")}</h2>
      {!history?.items.length ? <p className="notice">{l("copy.no.action.history")}</p> : <>
        {history.items.map((event) => <div className="record-row" key={event.id}><div><strong>{payrollEventLabel(event.actionType, locale)}</strong><p>{dateTime(event.createTime, locale)} · {l("copy.operator")}{event.actorUserId}{event.payslipId ? ` · ${l("copy.payslip")}${event.payslipId}` : ''}</p>{event.detail && <p>{event.detail}</p>}</div></div>)}
        <div className="pager"><span>{i18next.t('list.recordsPage', { ns: 'common', lng: locale, count: history.total, page: history.page })}</span><button disabled={historyPage <= 1} onClick={() => setHistoryPage(historyPage - 1)}>{l("copy.previous")}</button><button disabled={!history.hasNext} onClick={() => setHistoryPage(historyPage + 1)}>{l("copy.next")}</button></div>
      </>}
    </>}
  </section>
}
