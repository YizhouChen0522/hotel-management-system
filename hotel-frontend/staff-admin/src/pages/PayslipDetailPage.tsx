import { useLocale } from '../i18n/useLocale'
import { remainingPageText } from '../i18n/remaining-page-copy'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { addAdjustment, getPayment, getPayslip, getPeriod, listAdjustments, payCash, payslipStatus, type PayrollAdjustment, type PayrollPayment, type PayrollPeriod, type Payslip } from '../features/payroll/payroll-api'
import { useCashPostingReadiness } from '../features/finance/use-cash-posting-readiness'
import { dateTime, money } from '../features/reservation/format'

export function PayslipDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => remainingPageText(locale, value), [locale])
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('工资单读取失败')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, reload, session?.roles, l])

  async function saveAdjustment(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await addAdjustment(id, { type, direction, amount: Number(amount), reason: reason.trim(), requestKey: adjustmentKey })
      setNotice(l('调整已登记。请返回批次重新计算后再审核。'))
      setAdjustmentKey(crypto.randomUUID())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('工资调整失败'))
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
      setNotice(l('现金发放已记账，页面已重新读取后端事实。'))
      setPayKey(crypto.randomUUID())
      setConfirmPay(false)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('现金发放失败'))
    } finally {
      setBusy(false)
    }
  }

  const cashReady = slip && cash.shiftId !== null && cash.currency === slip.currency
    && cash.expected !== null && cash.expected >= slip.netPay

  return <section className="panel">
    <p><Link to={slip ? `/hr/payroll/${slip.payrollPeriodId}` : '/hr/payroll'}>{l('← 工资批次')}</Link></p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading ? <p>{l('正在读取工资单…')}</p> : slip && <>
      <div className="page-heading"><div><h1>{l('工资单 #')}{slip.id}</h1><p>{l('员工 #')}{slip.employeeId} · {l(payslipStatus[slip.status] || String(slip.status))}</p></div><button onClick={() => setReload((value) => value + 1)}>{l('刷新')}</button></div>
      {slip.blockedReason && <p className="error-banner">{l('计算阻塞：')}{slip.blockedReason}</p>}
      {slip.sourceChangeDetected && <p className="warning-banner">{l('计算后考勤或请假事实发生变化，后端将拒绝发放。')}</p>}
      <div className="form-grid">
        <p>{l('计薪方式：')}{slip.payType || l('待确定')} · {l('费率快照：')}{slip.rateSnapshot === null ? '—' : money(slip.rateSnapshot, slip.currency, locale)}</p>
        <p>{l('基本工资：')}{money(slip.basePay, slip.currency, locale)}</p>
        <p>{l('考勤工资：')}{money(slip.attendanceBasedPay, slip.currency, locale)} · {l('工作')} {slip.workedMinutes} {l('分钟')}</p>
        <p>{l('带薪假工资：')}{money(slip.paidLeavePay, slip.currency, locale)} · {l('数量')} {slip.paidLeaveAmount}</p>
        <p>{l('无薪假扣减：')}{money(slip.unpaidLeaveDeduction, slip.currency, locale)} · {l('数量')} {slip.unpaidLeaveAmount}</p>
        <p>{l('津贴：')}{money(slip.allowances, slip.currency, locale)} · {l('奖金：')}{money(slip.bonuses, slip.currency, locale)}</p>
        <p>{l('人工扣减：')}{money(slip.manualDeductions, slip.currency, locale)} · {l('其他调整：')}{money(slip.otherAdjustments, slip.currency, locale)}</p>
        <p>{l('应发：')}{money(slip.grossPay, slip.currency, locale)} · {l('扣减：')}{money(slip.totalDeductions, slip.currency, locale)}</p>
        <p><strong>{l('实发：')}{money(slip.netPay, slip.currency, locale)}</strong></p>
        <p>{l('考勤记录')} {slip.attendanceSessionCount} · {l('异常')} {slip.attendanceAnomalyCount} · {l('更正')} {slip.correctionFactCount}</p>
        <p>{l('计算：')}{dateTime(slip.calculatedAt, locale)} · {l('批准：')}{dateTime(slip.approvedAt, locale)} · {l('发放：')}{dateTime(slip.paidAt, locale)}</p>
      </div>
      <h2>{l('调整记录')}</h2>
      {!adjustments.length ? <p className="notice">{l('没有人工调整。')}</p> : adjustments.map((item) => <div className="record-row" key={item.id}><div><strong>{item.adjustmentType} · {item.direction} {money(item.amount, slip.currency, locale)}</strong><p>{item.reason} · {l('操作人 #')}{item.createdBy} · {dateTime(item.createTime, locale)}</p></div></div>)}
      {canAdjust && slip.status <= 1 && <form className="form-grid" onSubmit={saveAdjustment}>
        <label>{l('调整类型')}<select value={type} onChange={(event) => setType(event.target.value)}>{['BONUS', 'ALLOWANCE', 'DEDUCTION', 'REIMBURSEMENT', 'OTHER'].map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>{l('方向')}<select value={direction} onChange={(event) => setDirection(event.target.value)}><option value="ADD">{l('增加')}</option><option value="DEDUCT">{l('扣减')}</option></select></label>
        <label>{l('金额')}<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label>{l('理由')}<textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button disabled={busy}>{l('登记调整')}</button>
      </form>}
      <h2>{l('发放证明')}</h2>
      {payment ? <div className="record-row"><div><strong>{l('现金发放 #')}{payment.id} · {money(payment.amount, slip.currency, locale)}</strong><p>{l('营业日')} {payment.postingBusinessDate} · {dateTime(payment.paidAt, locale)}</p><p><Link to={`/finance/expenses/${payment.expenseId}`}>{l('关联费用 #')}{payment.expenseId}</Link></p></div></div> : <p className="notice">{l('尚无合法出款记录。银行及 Provider 出款尚未接入，不能凭手填参考号标记已发放。')}</p>}
      {canPay && slip.status === 2 && period?.approvedBy === session?.user.id &&
        <p className="notice">{l('您已批准本批次；按职责分离规则，须由另一名授权员工发放。')}</p>}
      {canPay && slip.status === 2 && period?.approvedBy !== session?.user.id && <div className="warning-banner">
        <p>{l('现金发放需要本操作员的有效收银班次、同币种钱箱和足额预计现金。')}</p>
        {cash.error && <p>{cash.error}</p>}
        <p>{cash.loading ? locale === 'en' ? 'Checking shift…' : '正在核对班次…' : cashReady ? `${locale === 'en' ? 'Shift' : '班次'} #${cash.shiftId} · ${locale === 'en' ? 'Expected cash' : '预计现金'} ${money(cash.expected!, slip.currency, locale)}` : <>{l('当前不满足现金发放条件。')}<Link to="/cashier">{l('前往收银班次')}</Link></>}</p>
        {!confirmPay ? <button disabled={!cashReady || busy} onClick={() => setConfirmPay(true)}>{l('准备现金发放')}</button> : <div className="actions"><button disabled={busy} onClick={() => void submitCashPayment()}>{l('确认真实现金支出')}</button><button disabled={busy} onClick={() => setConfirmPay(false)}>{l('返回')}</button></div>}
      </div>}
    </>}
  </section>
}
