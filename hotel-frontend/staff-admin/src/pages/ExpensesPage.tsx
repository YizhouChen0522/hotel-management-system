import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import {
  createExpense,
  expenseStatus,
  listExpenses,
  type Expense,
  type ExpenseFilters,
} from '../features/finance/ar-expense-api'
import type { Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { apiFetch } from '../lib/api/client'
import { useLocale } from '../i18n/useLocale'
import { expenseCategoryLabel } from '../i18n/business-labels'

const allCategories = ['MAINTENANCE', 'SUPPLIES', 'UTILITIES', 'TAX', 'VENDOR', 'OTHER']

export function ExpensesPage() {
  const { locale } = useLocale()
  const l = useCallback((key: string) => i18next.t(key, { ns: 'features.finance.finance_list_messages', lng: locale }), [locale])
  const navigate = useNavigate()
  const { session } = useAuth()
  const canUseAllCategories = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const categories = canUseAllCategories
    ? allCategories
    : allCategories.filter((category) => ['MAINTENANCE', 'SUPPLIES', 'VENDOR', 'OTHER'].includes(category))
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [filters, setFilters] = useState<ExpenseFilters>({ status: '', category: '', from: '', to: '', page: 1 })
  const [result, setResult] = useState<Page<Expense> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState('CNY')
  const [newCategory, setNewCategory] = useState('MAINTENANCE')
  const [description, setDescription] = useState('')
  const [expenseDate, setExpenseDate] = useState('')
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())
  const [businessDate, setBusinessDate] = useState('')

  useEffect(() => {
    let active = true
    apiFetch<{ businessDate: string }>('/api/admin/time-context')
      .then((value) => {
        if (active) {
          setBusinessDate(value.businessDate)
          setExpenseDate((current) => current || value.businessDate)
        }
      })
      .catch(() => { /* StaffLayout displays the time-context error. */ })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    listExpenses(filters)
      .then((value) => {
        if (active) {
          setResult(value)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.expenses"))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, reload, l])

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setFilters({ status, category, from, to, page: 1 })
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const created = await createExpense({
        amount: Number(amount),
        currency: currency.trim().toUpperCase(),
        category: newCategory,
        description: description.trim(),
        expenseDate,
        requestKey,
      })
      setRequestKey(crypto.randomUUID())
      navigate(`/finance/expenses/${created.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.could.not.create.expense"))
    } finally {
      setSaving(false)
    }
  }

  function movePage(page: number) {
    setLoading(true)
    setFilters((current) => ({ ...current, page }))
  }

  return <section>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.expenses', { ns: 'common', lng: locale })}</p><h2>{l("copy.expense.management")}</h2>
        <p>{l("expense.lifecycleGuidance")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    <p className="notice">{l("copy.business.date")}{businessDate || l("copy.loading")}. {l("expense.businessDateGuidance")}</p>
    <div className="actions"><button type="button" onClick={() => setCreating((value) => !value)}>
      {l(creating ? "copy.close.creation.form" : "copy.create.expense.draft")}
    </button></div>
    {creating && <form className="panel form-grid" onSubmit={(event) => void create(event)}>
      <h3>{l("copy.record.expense")}</h3>
      <label>{l("copy.amount")}<input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>{l("copy.currency")}<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)} /></label>
      <label>{l("copy.category")}<select value={newCategory} onChange={(event) => setNewCategory(event.target.value)}>
        {categories.map((item) => <option key={item} value={item}>{expenseCategoryLabel(item, locale)}</option>)}
      </select></label>
      <label>{l("copy.expense.date")}<input type="date" required value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} /></label>
      <label className="wide">{l("copy.description")}<textarea required maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <button type="submit" disabled={saving}>{l(saving ? "copy.saving" : "copy.create.draft")}</button>
    </form>}
    <form className="filter-bar" onSubmit={applyFilters}>
      <label>{l("copy.status")}<select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">{l("copy.all")}</option>{Object.entries(expenseStatus).map(([code, label]) => <option key={code} value={code}>{l(label)}</option>)}
      </select></label>
      <label>{l("copy.category")}<select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">{l("copy.all")}</option>{allCategories.map((item) => <option key={item} value={item}>{expenseCategoryLabel(item, locale)}</option>)}
      </select></label>
      <label>{l("copy.start.date")}<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>{l("copy.end.date")}<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <button type="submit">{l("copy.filter")}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l("copy.loading.expenses")}</p>}
    {result && <>
      <p className="notice">{i18next.t('list.expensesPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((expense) =>
        <Link className="panel finance-refund-row" to={`/finance/expenses/${expense.id}`} key={expense.id}>
          <strong>#{expense.id} · {expenseCategoryLabel(expense.category, locale)} · {money(expense.amount, expense.currency, locale)}</strong>
          <span>{expenseStatus[expense.status]
            ? l(expenseStatus[expense.status])
            : i18next.t('enum.unknown', { ns: 'common', lng: locale, value: expense.status })} · {expense.expenseDate}</span>
          <span>{expense.description}</span><small>{dateTime(expense.createTime, locale)}</small>
        </Link>)}</div> : <p className="notice">{l("copy.no.expenses.match.these.filters")}</p>}
      <div className="pager">
        <button type="button" disabled={filters.page === 1} onClick={() => movePage(filters.page - 1)}>{l("copy.previous")}</button>
        <span>{filters.page}</span>
        <button type="button" disabled={!result.hasNext} onClick={() => movePage(filters.page + 1)}>{l("copy.next")}</button>
      </div>
    </>}
  </section>
}
