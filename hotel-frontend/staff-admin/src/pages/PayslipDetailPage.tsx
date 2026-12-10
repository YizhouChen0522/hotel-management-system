import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { addAdjustment, getPayment, getPayslip, getPeriod, listAdjustments, payCash, payslipStatus, type PayrollAdjustment, type PayrollPayment, type PayrollPeriod, type Payslip } from '../features/payroll/payroll-api'
import { useCashPostingReadiness } from '../features/finance/use-cash-posting-readiness'
import { dateTime, money } from '../features/reservation/format'

export function PayslipDetailPage() {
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '工资单读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, reload, session?.roles])

  async function saveAdjustment(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await addAdjustment(id, { type, direction, amount: Number(amount), reason: reason.trim(), requestKey: adjustmentKey })
      setNotice('调整已登记。请返回批次重新计算后再审核。')
      setAdjustmentKey(crypto.randomUUID())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '工资调整失败')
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
      setNotice('现金发放已记账，页面已重新读取后端事实。')
      setPayKey(crypto.randomUUID())
      setConfirmPay(false)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '现金发放失败')
    } finally {
      setBusy(false)
    }
  }

  const cashReady = slip && cash.shiftId !== null && cash.currency === slip.currency
    && cash.expected !== null && cash.expected >= slip.netPay

  return <section className="panel">
    <p><Link to={slip ? `/hr/payroll/${slip.payrollPeriodId}` : '/hr/payroll'}>← 工资批次</Link></p>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading ? <p>正在读取工资单…</p> : slip && <>
      <div className="page-heading"><div><h1>工资单 #{slip.id}</h1><p>员工 #{slip.employeeId} · {payslipStatus[slip.status] || slip.status}</p></div><button onClick={() => setReload((value) => value + 1)}>刷新</button></div>
      {slip.blockedReason && <p className="error-banner">计算阻塞：{slip.blockedReason}</p>}
      {slip.sourceChangeDetected && <p className="warning-banner">计算后考勤或请假事实发生变化，后端将拒绝发放。</p>}
      <div className="form-grid">
        <p>计薪方式：{slip.payType || '待确定'} · 费率快照：{slip.rateSnapshot === null ? '—' : money(slip.rateSnapshot, slip.currency)}</p>
        <p>基本工资：{money(slip.basePay, slip.currency)}</p>
        <p>考勤工资：{money(slip.attendanceBasedPay, slip.currency)} · 工作 {slip.workedMinutes} 分钟</p>
        <p>带薪假工资：{money(slip.paidLeavePay, slip.currency)} · 数量 {slip.paidLeaveAmount}</p>
        <p>无薪假扣减：{money(slip.unpaidLeaveDeduction, slip.currency)} · 数量 {slip.unpaidLeaveAmount}</p>
        <p>津贴：{money(slip.allowances, slip.currency)} · 奖金：{money(slip.bonuses, slip.currency)}</p>
        <p>人工扣减：{money(slip.manualDeductions, slip.currency)} · 其他调整：{money(slip.otherAdjustments, slip.currency)}</p>
        <p>应发：{money(slip.grossPay, slip.currency)} · 扣减：{money(slip.totalDeductions, slip.currency)}</p>
        <p><strong>实发：{money(slip.netPay, slip.currency)}</strong></p>
        <p>考勤记录 {slip.attendanceSessionCount} · 异常 {slip.attendanceAnomalyCount} · 更正 {slip.correctionFactCount}</p>
        <p>计算：{dateTime(slip.calculatedAt)} · 批准：{dateTime(slip.approvedAt)} · 发放：{dateTime(slip.paidAt)}</p>
      </div>
      <h2>调整记录</h2>
      {!adjustments.length ? <p className="notice">没有人工调整。</p> : adjustments.map((item) => <div className="record-row" key={item.id}><div><strong>{item.adjustmentType} · {item.direction} {money(item.amount, slip.currency)}</strong><p>{item.reason} · 操作人 #{item.createdBy} · {dateTime(item.createTime)}</p></div></div>)}
      {canAdjust && slip.status <= 1 && <form className="form-grid" onSubmit={saveAdjustment}>
        <label>调整类型<select value={type} onChange={(event) => setType(event.target.value)}>{['BONUS', 'ALLOWANCE', 'DEDUCTION', 'REIMBURSEMENT', 'OTHER'].map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>方向<select value={direction} onChange={(event) => setDirection(event.target.value)}><option value="ADD">增加</option><option value="DEDUCT">扣减</option></select></label>
        <label>金额<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label>理由<textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button disabled={busy}>登记调整</button>
      </form>}
      <h2>发放证明</h2>
      {payment ? <div className="record-row"><div><strong>现金发放 #{payment.id} · {money(payment.amount, slip.currency)}</strong><p>营业日 {payment.postingBusinessDate} · {dateTime(payment.paidAt)}</p><p><Link to={`/finance/expenses/${payment.expenseId}`}>关联费用 #{payment.expenseId}</Link></p></div></div> : <p className="notice">尚无合法出款记录。银行及 Provider 出款尚未接入，不能凭手填参考号标记已发放。</p>}
      {canPay && slip.status === 2 && period?.approvedBy === session?.user.id &&
        <p className="notice">您已批准本批次；按职责分离规则，须由另一名授权员工发放。</p>}
      {canPay && slip.status === 2 && period?.approvedBy !== session?.user.id && <div className="warning-banner">
        <p>现金发放需要本操作员的有效收银班次、同币种钱箱和足额预计现金。</p>
        {cash.error && <p>{cash.error}</p>}
        <p>{cash.loading ? '正在核对班次…' : cashReady ? `班次 #${cash.shiftId} · 预计现金 ${money(cash.expected!, slip.currency)}` : <>当前不满足现金发放条件。<Link to="/cashier">前往收银班次</Link></>}</p>
        {!confirmPay ? <button disabled={!cashReady || busy} onClick={() => setConfirmPay(true)}>准备现金发放</button> : <div className="actions"><button disabled={busy} onClick={() => void submitCashPayment()}>确认真实现金支出</button><button disabled={busy} onClick={() => setConfirmPay(false)}>返回</button></div>}
      </div>}
    </>}
  </section>
}
