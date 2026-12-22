import { useLocale } from '../i18n/useLocale'
import { financeDetailText } from '../features/finance/finance-detail-copy'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import {
  getExpense,
  payExpenseCash,
  processExpense,
  expenseStatus,
  type ExpenseDetail,
} from '../features/finance/ar-expense-api'
import { dateTime, money } from '../features/reservation/format'
import { useCashPostingReadiness } from '../features/finance/use-cash-posting-readiness'

type Action = 'submit' | 'approve' | 'reject' | 'cancel'

const actionLabels: Record<Action, string> = {
  submit: '提交审批',
  approve: '批准费用',
  reject: '拒绝费用',
  cancel: '取消费用',
}

export function ExpenseDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => financeDetailText(locale, value), [locale])
  const id = Number(useParams().id)
  const { session } = useAuth()
  const [detail, setDetail] = useState<ExpenseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [action, setAction] = useState<Action | null>(null)
  const [reason, setReason] = useState('')
  const [requestKey, setRequestKey] = useState('')
  const [saving, setSaving] = useState(false)
  const cash = useCashPostingReadiness(reload)
  const [cashConfirm, setCashConfirm] = useState(false)
  const [cashRequestKey, setCashRequestKey] = useState('')

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id < 1) return
    let active = true
    getExpense(id)
      .then((value) => {
        if (active) {
          setDetail(value)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : l('费用读取失败'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, reload, l])

  function prepare(next: Action) {
    setAction(next)
    setReason('')
    setRequestKey(crypto.randomUUID())
    setError('')
  }

  async function confirm() {
    if (!action || saving) return
    setSaving(true)
    setError('')
    try {
      await processExpense(id, action, reason.trim(), requestKey)
      setNotice(`${l(actionLabels[action])}${l('已由后端受理。')}`)
      setAction(null)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('费用操作失败'))
    } finally {
      setSaving(false)
    }
  }

  async function confirmCashPayment() {
    if (saving || !cashRequestKey) return
    setSaving(true)
    setError('')
    try {
      await payExpenseCash(id, cashRequestKey)
      setNotice(l('现金支出已由后端记入 Cashier 班次和费用账务。'))
      setCashConfirm(false)
      setCashRequestKey('')
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('现金支付失败'))
    } finally {
      setSaving(false)
    }
  }

  if (!Number.isSafeInteger(id) || id < 1) return <p className="error-banner">{l('费用编号无效。')}</p>

  const expense = detail?.expense
  const isCreator = expense?.createdBy === session?.user.id
  const canReview = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canSubmit = expense?.status === 0 && (isCreator || canReview)
  const canCancel = (expense?.status === 0 || expense?.status === 1) && (isCreator || canReview)
  const canApprove = expense?.status === 1 && canReview && !isCreator

  return <section>
    <div className="page-heading">
      <div><p className="kicker">FINANCE · EXPENSE</p><h2>{l("费用 #")}{id}</h2>
        <Link to="/finance/expenses">{l('← 返回费用列表')}</Link> · <Link to="/finance">{l('财务工作台')}</Link></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading && <p className="notice">{l('正在读取费用详情…')}</p>}
    {expense && detail && <>
      <div className="finance-summary">
        <div className="panel"><small>{l('金额')}</small><strong>{money(expense.amount, expense.currency, locale)}</strong><span>{expense.category}</span></div>
        <div className="panel"><small>{l('状态')}</small><strong>{l(expenseStatus[expense.status] || String(expense.status))}</strong><span>{l('发生日期')} {expense.expenseDate}</span></div>
        <div className="panel"><small>{l('实际净支出')}</small><strong>{money(detail.netCashExpense, expense.currency, locale)}</strong><span>{l('由后端财务事实计算')}</span></div>
      </div>
      <article className="panel">
        <h3>{l('业务事实')}</h3>
        <p>{expense.description}</p>
        <div className="record-row"><span>{l('创建人 #')}{expense.createdBy} · {dateTime(expense.createTime, locale)}</span>
          <span>{l("批准人")} {expense.approvedBy ? `#${expense.approvedBy}` : '—'} · {expense.approvedAt ? dateTime(expense.approvedAt, locale) : '—'}</span>
          <span>{l("支付人")} {expense.paidBy ? `#${expense.paidBy}` : '—'} · {expense.paidAt ? dateTime(expense.paidAt, locale) : '—'}</span>
          {expense.rejectionReason && <span>{l("拒绝原因：")}{expense.rejectionReason}</span>}
          {expense.relatedType && <span>{l("业务关联：")}{expense.relatedType} #{expense.relatedId}</span>}
          {expense.relatedType === 'FOLIO' && expense.relatedId &&
            <Link to={`/finance/folios/${expense.relatedId}`}>{l("查看关联 Folio #")}{expense.relatedId}</Link>}
          {expense.paymentMethod && <span>{l("支付记录：")}{expense.paymentMethod} · {expense.externalReference || l('无外部编号')}</span>}
        </div>
      </article>
      <article className="panel">
        <h3>{l('可执行操作')}</h3>
        <div className="actions">
          {canSubmit && <button type="button" onClick={() => prepare('submit')}>{l('提交审批')}</button>}
          {canApprove && <button type="button" onClick={() => prepare('approve')}>{l('批准')}</button>}
          {canApprove && <button type="button" onClick={() => prepare('reject')}>{l('拒绝')}</button>}
          {canCancel && <button type="button" onClick={() => prepare('cancel')}>{l('取消')}</button>}
          {expense.status === 2 && canReview && cash.shiftId && cash.currency === expense.currency &&
            cash.expected != null && cash.expected >= expense.amount && <button type="button" onClick={() => {
            setCashRequestKey(crypto.randomUUID())
            setCashConfirm(true)
          }}>{l('现金支付')}</button>}
        </div>
        {action && <div className="warning-banner">
          <p>{l('确认')}{l(actionLabels[action])} #{id}？{l('正式权限、状态及职责分离由后端再次校验。')}</p>
          {(action === 'reject' || action === 'cancel') &&
            <label>{l('原因')}<input required={action === 'reject'} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
          <div className="actions">
            <button type="button" disabled={saving} onClick={() => setAction(null)}>{l('返回')}</button>
            <button type="button" disabled={saving || (action === 'reject' && !reason.trim())} onClick={() => void confirm()}>
              {saving ? l('提交中…') : `${l('确认')}${l(actionLabels[action])}`}
            </button>
          </div>
        </div>}
        {cashConfirm && <div className="warning-banner">
          <p>{l("确认从本人有效 Cashier 班次实际支付 ")}{money(expense.amount, expense.currency, locale)}{l(" 现金？后端将校验抽屉余额并记录唯一支出流水。")}</p>
          <div className="actions">
            <button type="button" disabled={saving} onClick={() => setCashConfirm(false)}>{l('返回')}</button>
            <button type="button" disabled={saving} onClick={() => void confirmCashPayment()}>{l(saving ? '提交中…' : '确认现金已支付')}</button>
          </div>
        </div>}
        {expense.status === 2 && <>
          <p className="notice">{cash.loading ? l('正在核对本人班次…') : cash.error || !cash.shiftId
            ? cash.error || l('本人没有 ACTIVE Cashier 班次。')
            : `${l('本人班次 #')}${cash.shiftId} · ${cash.currency} · ${l('预计现金')} ${cash.expected == null ? l('读取中') : money(cash.expected, cash.currency || expense.currency, locale)}`}</p>
          {cash.shiftId && cash.currency !== expense.currency && <p className="warning-banner">{l('当前钱箱币种与费用不符。')}</p>}
          {cash.shiftId && cash.currency === expense.currency && cash.expected != null && cash.expected < expense.amount &&
            <p className="warning-banner">{l('当前钱箱预计现金不足，后端拒绝现金支出。')}</p>}
          <p className="notice">{l('Provider、转账和其他渠道尚无可信对外付款确认流程，后端拒绝直接标记已支付。')}</p>
        </>}
        <Link to="/cashier">{l('查看我的 Cashier 班次')}</Link>
      </article>
      {detail.reversals.length > 0 && <article className="panel"><h3>{l('冲正记录')}</h3>
        {detail.reversals.map((item) => <div className="record-row" key={item.id}>
          <strong>#{item.id} · {money(item.amount, expense.currency, locale)}</strong><span>{l("状态")} {item.status} · {l("操作人 #")}{item.initiatedBy}</span><small>{item.reason}</small>
        </div>)}
      </article>}
    </>}
  </section>
}
