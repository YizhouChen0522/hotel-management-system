import { useEffect, useState, type FormEvent } from 'react'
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

const allCategories = ['MAINTENANCE', 'SUPPLIES', 'UTILITIES', 'TAX', 'VENDOR', 'OTHER']

export function ExpensesPage() {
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
        if (active) setError(cause instanceof Error ? cause.message : '费用读取失败')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, reload])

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
      setError(cause instanceof Error ? cause.message : '费用创建失败')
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
      <div><p className="kicker">FINANCE · EXPENSES</p><h2>费用管理</h2>
        <p>按正式费用状态流转；Cashier 支出、退款和 Payroll 不自动计入此处。</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button>
    </div>
    <p className="notice">当前营业日：{businessDate || '读取中'}。费用日期由员工填写，正式支付入账仍由后端营业日控制。</p>
    <div className="actions"><button type="button" onClick={() => setCreating((value) => !value)}>
      {creating ? '收起创建表单' : '登记费用草稿'}
    </button></div>
    {creating && <form className="panel form-grid" onSubmit={(event) => void create(event)}>
      <h3>登记费用</h3>
      <label>金额<input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>币种<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)} /></label>
      <label>分类<select value={newCategory} onChange={(event) => setNewCategory(event.target.value)}>
        {categories.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label>发生日期<input type="date" required value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} /></label>
      <label className="wide">说明<textarea required maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <button type="submit" disabled={saving}>{saving ? '保存中…' : '创建草稿'}</button>
    </form>}
    <form className="filter-bar" onSubmit={applyFilters}>
      <label>状态<select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">全部</option>{Object.entries(expenseStatus).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select></label>
      <label>分类<select value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">全部</option>{allCategories.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label>起始日期<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>结束日期<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <button type="submit">筛选</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">正在读取费用…</p>}
    {result && <>
      <p className="notice">共 {result.total} 笔 · 第 {result.page} 页</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((expense) =>
        <Link className="panel finance-refund-row" to={`/finance/expenses/${expense.id}`} key={expense.id}>
          <strong>#{expense.id} · {expense.category} · {money(expense.amount, expense.currency)}</strong>
          <span>{expenseStatus[expense.status] || `状态 ${expense.status}`} · {expense.expenseDate}</span>
          <span>{expense.description}</span><small>{dateTime(expense.createTime)}</small>
        </Link>)}</div> : <p className="notice">没有符合条件的费用记录。</p>}
      <div className="pager">
        <button type="button" disabled={filters.page === 1} onClick={() => movePage(filters.page - 1)}>上一页</button>
        <span>{filters.page}</span>
        <button type="button" disabled={!result.hasNext} onClick={() => movePage(filters.page + 1)}>下一页</button>
      </div>
    </>}
  </section>
}
