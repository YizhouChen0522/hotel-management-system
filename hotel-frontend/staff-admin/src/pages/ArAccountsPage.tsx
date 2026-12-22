import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  createArAccount,
  listArAccounts,
  type ArAccountRow,
  type ArFilters,
} from '../features/finance/ar-expense-api'
import type { Page } from '../features/finance/finance-api'
import { money } from '../features/reservation/format'
import { financeListText } from '../features/finance/finance-list-messages'
import { useLocale } from '../i18n/useLocale'

const accountTypes = [
  'COMPANY', 'TRAVEL_AGENCY', 'OTA', 'GOVERNMENT', 'CONTRACT_ACCOUNT', 'OTHER',
]

export function ArAccountsPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => financeListText(locale, value), [locale])
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [accountType, setAccountType] = useState('')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<ArFilters>({ status: '', accountType: '', query: '', page: 1 })
  const [result, setResult] = useState<Page<ArAccountRow> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [newType, setNewType] = useState('COMPANY')
  const [currency, setCurrency] = useState('CNY')
  const [creditLimit, setCreditLimit] = useState('')
  const [terms, setTerms] = useState('')

  useEffect(() => {
    let active = true
    listArAccounts(filters)
      .then((value) => {
        if (active) {
          setResult(value)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : l('AR 账户读取失败'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, reload, l])

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setFilters({ status, accountType, query: search.trim(), page: 1 })
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const created = await createArAccount({
        accountType: newType,
        name: name.trim(),
        currency: currency.trim().toUpperCase(),
        creditLimit: creditLimit ? Number(creditLimit) : null,
        paymentTermsDays: terms ? Number(terms) : null,
      })
      navigate(`/finance/ar/${created.account.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('AR 账户创建失败'))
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
      <div><p className="kicker">FINANCE · ACCOUNTS RECEIVABLE</p><h2>{l('应收账款')}</h2>
        <p>{l('余额与流水来自 AR 后端账本；收款需先有可核实的实际资金事实。')}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button>
    </div>
    <div className="actions">
      <button type="button" onClick={() => setCreating((value) => !value)}>
        {l(creating ? '收起创建表单' : '新建 AR 账户')}
      </button>
    </div>
    {creating && <form className="panel form-grid" onSubmit={(event) => void create(event)}>
      <h3>{l('新建应收账户')}</h3>
      <label>{l('账户名称')}<input required maxLength={150} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{l('类型')}<select value={newType} onChange={(event) => setNewType(event.target.value)}>
        {accountTypes.map((type) => <option key={type} value={type}>{type}</option>)}
      </select></label>
      <label>{l('币种')}<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)} /></label>
      <label>{l('授信上限（可选）')}<input type="number" min="0" step="0.01" value={creditLimit} onChange={(event) => setCreditLimit(event.target.value)} /></label>
      <label>{l('账期天数（可选）')}<input type="number" min="0" max="3650" value={terms} onChange={(event) => setTerms(event.target.value)} /></label>
      <button type="submit" disabled={saving}>{l(saving ? '保存中…' : '创建账户')}</button>
    </form>}
    <form className="filter-bar" onSubmit={applyFilters}>
      <label>{l('状态')}<select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">{l('全部')}</option><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option>
      </select></label>
      <label>{l('类型')}<select value={accountType} onChange={(event) => setAccountType(event.target.value)}>
        <option value="">{l('全部')}</option>{accountTypes.map((type) => <option key={type} value={type}>{type}</option>)}
      </select></label>
      <label>{l('名称或外部编号')}<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="submit">{l('筛选')}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l('正在读取 AR 账户…')}</p>}
    {result && <>
      <p className="notice">{locale === 'en' ? `${result.total} accounts · Page ${result.page}` : `共 ${result.total} 个账户 · 第 ${result.page} 页`}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((account) =>
        <Link className="panel finance-refund-row" to={`/finance/ar/${account.id}`} key={account.id}>
          <strong>#{account.id} · {account.name}</strong>
          <span>{account.accountType} · {account.status} · {account.currency}</span>
          <span>{l('未收余额')} {money(account.outstanding, account.currency, locale)}</span>
        </Link>)}</div> : <p className="notice">{l('没有符合条件的 AR 账户。')}</p>}
      <div className="pager">
        <button type="button" disabled={filters.page === 1} onClick={() => movePage(filters.page - 1)}>{l('上一页')}</button>
        <span>{filters.page}</span>
        <button type="button" disabled={!result.hasNext} onClick={() => movePage(filters.page + 1)}>{l('下一页')}</button>
      </div>
    </>}
  </section>
}
