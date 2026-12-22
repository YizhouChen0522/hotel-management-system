import { useLocale } from '../i18n/useLocale'
import { remainingPageText } from '../i18n/remaining-page-copy'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { getPeriod, listHistory, listPayslips, periodAction, periodStatus, payslipStatus, type PayrollAction, type PayrollPeriod, type Payslip } from '../features/payroll/payroll-api'
import type { Page } from '../features/workforce/workforce-api'
import { dateTime, money } from '../features/reservation/format'

export function PayrollDetailPage() {
  const { locale } = useLocale()
  const l = (value: string) => remainingPageText(locale, value)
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : remainingPageText(locale, '工资批次读取失败')) })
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
      setError(cause instanceof Error ? cause.message : l('工资批次操作失败'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <p><Link to="/hr/payroll">{l('← 工资批次')}</Link></p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>{l('正在读取工资批次…')}</p> : period && <>
      <div className="page-heading"><div><h1>{locale === 'en' ? 'Payroll run' : '工资批次'} #{period.id}</h1><p>{l(periodStatus[period.status] || String(period.status))} · {period.currency}</p></div><button onClick={() => setReload((value) => value + 1)}>{l('刷新')}</button></div>
      <div className="form-grid"><p>{l('周期：')}{dateTime(period.periodStart, locale)} — {dateTime(period.periodEnd, locale)}</p><p>{l('计算政策：')}{period.policyId ? `#${period.policyId}` : l('未绑定')}</p><p>{l('创建人：')}#{period.createdBy}</p><p>{l('审批人：')}{period.approvedBy ? `#${period.approvedBy}` : l('待审批')}</p><p>{l('审批时间：')}{dateTime(period.approvedAt, locale)}</p><p>{l('发放时间：')}{dateTime(period.paidAt, locale)}</p></div>
      <div className="actions">
        {canCalculate && period.status <= 1 && <button disabled={busy} onClick={() => setConfirm('calculate')}>{l('重新计算')}</button>}
        {canApprove && period.status === 1 && period.createdBy !== session?.user.id && <button disabled={busy} onClick={() => setConfirm('approve')}>{l('批准批次')}</button>}
        {canApprove && period.status === 3 && <button disabled={busy} onClick={() => setConfirm('close')}>{l('关闭批次')}</button>}
      </div>
      {confirm && <div className="warning-banner"><p>{l('请确认执行')}{l(confirm === 'calculate' ? '计算' : confirm === 'approve' ? '批准' : '关闭')}{l('。后端将重新检查批次状态与权限。')}</p><div className="actions"><button disabled={busy} onClick={() => void act()}>{l('确认操作')}</button><button disabled={busy} onClick={() => setConfirm(null)}>{l('返回')}</button></div></div>}
      <h2>{l('工资单')}</h2>
      {!slips?.items.length ? <p className="notice">{l('批次尚无工资单，请先计算。')}</p> : <>
        {slips.items.map((slip) => <div className="record-row" key={slip.id}><div><Link to={`/hr/payroll/payslips/${slip.id}`}><strong>{l('工资单 #')}{slip.id} · {l('员工 #')}{slip.employeeId}</strong></Link><p>{l(payslipStatus[slip.status] || String(slip.status))} · {l('应发')} {money(slip.grossPay, slip.currency, locale)} · {l('实发')} {money(slip.netPay, slip.currency, locale)}</p>{slip.blockedReason && <p className="error-banner">{l('阻塞：')}{slip.blockedReason}</p>}{slip.sourceChangeDetected && <p className="warning-banner">{l('批准后考勤或请假来源发生变化，需人工核查。')}</p>}</div></div>)}
        <div className="pager"><span>{locale === 'en' ? `${slips.total} payslips · page ${slips.page}` : `共 ${slips.total} 张 · 第 ${slips.page} 页`}</span><button disabled={slipPage <= 1} onClick={() => setSlipPage(slipPage - 1)}>{l('上一页')}</button><button disabled={!slips.hasNext} onClick={() => setSlipPage(slipPage + 1)}>{l('下一页')}</button></div>
      </>}
      <h2>{l('操作历史')}</h2>
      {!history?.items.length ? <p className="notice">{l('暂无操作历史。')}</p> : <>
        {history.items.map((event) => <div className="record-row" key={event.id}><div><strong>{event.actionType}</strong><p>{dateTime(event.createTime, locale)} · {l('操作人 #')}{event.actorUserId}{event.payslipId ? ` · ${l('工资单 #')}${event.payslipId}` : ''}</p>{event.detail && <p>{event.detail}</p>}</div></div>)}
        <div className="pager"><span>{locale === 'en' ? `${history.total} events · page ${history.page}` : `共 ${history.total} 条 · 第 ${history.page} 页`}</span><button disabled={historyPage <= 1} onClick={() => setHistoryPage(historyPage - 1)}>{l('上一页')}</button><button disabled={!history.hasNext} onClick={() => setHistoryPage(historyPage + 1)}>{l('下一页')}</button></div>
      </>}
    </>}
  </section>
}
