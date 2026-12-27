import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'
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
import { expenseCategoryLabel, expenseReversalLabel, fundingSourceLabel } from '../i18n/business-labels'

type Action = 'submit' | 'approve' | 'reject' | 'cancel'

const actionLabels: Record<Action, string> = {
  submit: 'copy.submit.for.review',
  approve: 'copy.approve.expense',
  reject: 'copy.reject.expense',
  cancel: 'copy.cancel.expense',
}

export function ExpenseDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((key: string) => i18next.t(key, { ns: 'features.finance.finance_detail_copy', lng: locale }), [locale])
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
        if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.expense"))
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
      setNotice(`${l(actionLabels[action])}${l("copy.was.accepted.by.the.server")}`)
      setAction(null)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.expense.action.failed"))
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
      setNotice(l("expense.cashPayoutRecorded"))
      setCashConfirm(false)
      setCashRequestKey('')
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.cash.payment.failed"))
    } finally {
      setSaving(false)
    }
  }

  if (!Number.isSafeInteger(id) || id < 1) return <p className="error-banner">{l("copy.invalid.expense.id")}</p>

  const expense = detail?.expense
  const isCreator = expense?.createdBy === session?.user.id
  const canReview = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canSubmit = expense?.status === 0 && (isCreator || canReview)
  const canCancel = (expense?.status === 0 || expense?.status === 1) && (isCreator || canReview)
  const canApprove = expense?.status === 1 && canReview && !isCreator

  return <section>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.expense', { ns: 'common', lng: locale })}</p><h2>{l("copy.expense")}{id}</h2>
        <Link to="/finance/expenses">{l("copy.back.to.expenses")}</Link> · <Link to="/finance">{l("copy.finance.workbench")}</Link></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading && <p className="notice">{l("copy.loading.expense.details")}</p>}
    {expense && detail && <>
      <div className="finance-summary">
        <div className="panel"><small>{l("copy.amount")}</small><strong>{money(expense.amount, expense.currency, locale)}</strong><span>{expenseCategoryLabel(expense.category, locale)}</span></div>
        <div className="panel"><small>{l("copy.status")}</small><strong>{l(expenseStatus[expense.status] || String(expense.status))}</strong><span>{l("copy.expense.date")} {expense.expenseDate}</span></div>
        <div className="panel"><small>{l("copy.net.amount.paid")}</small><strong>{money(detail.netCashExpense, expense.currency, locale)}</strong><span>{l("copy.calculated.from.server.financial.facts")}</span></div>
      </div>
      <article className="panel">
        <h3>{l("copy.business.facts")}</h3>
        <p>{expense.description}</p>
        <div className="record-row"><span>{l("copy.created.by")}{expense.createdBy} · {dateTime(expense.createTime, locale)}</span>
          <span>{l("copy.approved.by")} {expense.approvedBy ? `#${expense.approvedBy}` : '—'} · {expense.approvedAt ? dateTime(expense.approvedAt, locale) : '—'}</span>
          <span>{l("copy.paid.by")} {expense.paidBy ? `#${expense.paidBy}` : '—'} · {expense.paidAt ? dateTime(expense.paidAt, locale) : '—'}</span>
          {expense.rejectionReason && <span>{l("copy.rejection.reason")}{expense.rejectionReason}</span>}
          {expense.relatedType && <span>{l("copy.related.record")}{expense.relatedType} #{expense.relatedId}</span>}
          {expense.relatedType === 'FOLIO' && expense.relatedId &&
            <Link to={`/finance/folios/${expense.relatedId}`}>{l("copy.view.related.folio")}{expense.relatedId}</Link>}
          {expense.paymentMethod && <span>{l("copy.payment.record")}{fundingSourceLabel(expense.paymentMethod, locale)} · {expense.externalReference || l("copy.no.external.reference")}</span>}
        </div>
      </article>
      <article className="panel">
        <h3>{l("copy.available.actions")}</h3>
        <div className="actions">
          {canSubmit && <button type="button" onClick={() => prepare('submit')}>{l("copy.submit.for.review")}</button>}
          {canApprove && <button type="button" onClick={() => prepare('approve')}>{l("copy.approve")}</button>}
          {canApprove && <button type="button" onClick={() => prepare('reject')}>{l("copy.reject")}</button>}
          {canCancel && <button type="button" onClick={() => prepare('cancel')}>{l("copy.cancel")}</button>}
          {expense.status === 2 && canReview && cash.shiftId && cash.currency === expense.currency &&
            cash.expected != null && cash.expected >= expense.amount && <button type="button" onClick={() => {
            setCashRequestKey(crypto.randomUUID())
            setCashConfirm(true)
          }}>{l("copy.cash.payment")}</button>}
        </div>
        {action && <div className="warning-banner">
          <p>{l("copy.confirm")}{l(actionLabels[action])} #{id}？{l("copy.the.server.rechecks.authorization.status.and.separation.of.duties")}</p>
          {(action === 'reject' || action === 'cancel') &&
            <label>{l("copy.reason")}<input required={action === 'reject'} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
          <div className="actions">
            <button type="button" disabled={saving} onClick={() => setAction(null)}>{l("copy.back")}</button>
            <button type="button" disabled={saving || (action === 'reject' && !reason.trim())} onClick={() => void confirm()}>
              {saving ? l("copy.submitting") : `${l("copy.confirm")}${l(actionLabels[action])}`}
            </button>
          </div>
        </div>}
        {cashConfirm && <div className="warning-banner">
          <p>{l("copy.confirm.actual.cash.payment.of")}{money(expense.amount, expense.currency, locale)}{l("cashier.activeShiftPayoutConfirmation")}</p>
          <div className="actions">
            <button type="button" disabled={saving} onClick={() => setCashConfirm(false)}>{l("copy.back")}</button>
            <button type="button" disabled={saving} onClick={() => void confirmCashPayment()}>{l(saving ? "copy.submitting" : "copy.confirm.cash.paid")}</button>
          </div>
        </div>}
        {expense.status === 2 && <>
          <p className="notice">{cash.loading ? l("copy.checking.your.cashier.shift") : cash.error || !cash.shiftId
            ? cash.error || l("copy.you.have.no.active.cashier.shift")
            : `${l("copy.my.shift")}${cash.shiftId} · ${cash.currency} · ${l("copy.expected.cash")} ${cash.expected == null ? l("copy.loading") : money(cash.expected, cash.currency || expense.currency, locale)}`}</p>
          {cash.shiftId && cash.currency !== expense.currency && <p className="warning-banner">{l("copy.the.cash.drawer.currency.differs.from.the.expense")}</p>}
          {cash.shiftId && cash.currency === expense.currency && cash.expected != null && cash.expected < expense.amount &&
            <p className="warning-banner">{l("cashier.insufficientExpectedBalance")}</p>}
          <p className="notice">{l("copy.unsupportedExpenseDisbursementChannels")}</p>
        </>}
        <Link to="/cashier">{l("copy.view.my.cashier.shifts")}</Link>
      </article>
      {detail.reversals.length > 0 && <article className="panel"><h3>{l("copy.reversal.history")}</h3>
        {detail.reversals.map((item) => <div className="record-row" key={item.id}>
          <strong>#{item.id} · {money(item.amount, expense.currency, locale)}</strong><span>{l("copy.status")} {expenseReversalLabel(item.status, locale)} · {l("copy.operator")}{item.initiatedBy}</span><small>{item.reason}</small>
        </div>)}
      </article>}
    </>}
  </section>
}
