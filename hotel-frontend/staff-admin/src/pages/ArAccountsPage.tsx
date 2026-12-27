import { i18next } from '../i18n/instance'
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

import { useLocale } from '../i18n/useLocale'
import { arAccountLabel, arAccountStatusLabel } from '../i18n/business-labels'

const accountTypes = [
  'COMPANY', 'TRAVEL_AGENCY', 'OTA', 'GOVERNMENT', 'CONTRACT_ACCOUNT', 'OTHER',
]

export function ArAccountsPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.finance_list_messages', lng: locale }), [locale])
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
        if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.ar.accounts"))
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
      setError(cause instanceof Error ? cause.message : l("copy.could.not.create.ar.account"))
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
      <div><p className="kicker">{i18next.t('decor.arAccounts', { ns: 'common', lng: locale })}</p><h2>{l("copy.accounts.receivable")}</h2>
        <p>{l("ar.verifiedCollectionGuidance")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    <div className="actions">
      <button type="button" onClick={() => setCreating((value) => !value)}>
        {l(creating ? "copy.close.creation.form" : "copy.new.ar.account")}
      </button>
    </div>
    {creating && <form className="panel form-grid" onSubmit={(event) => void create(event)}>
      <h3>{l("copy.create.receivable.account")}</h3>
      <label>{l("copy.account.name")}<input required maxLength={150} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{l("copy.type")}<select value={newType} onChange={(event) => setNewType(event.target.value)}>
        {accountTypes.map((type) => <option key={type} value={type}>{arAccountLabel(type, locale)}</option>)}
      </select></label>
      <label>{l("copy.currency")}<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)} /></label>
      <label>{l("copy.credit.limit.optional")}<input type="number" min="0" step="0.01" value={creditLimit} onChange={(event) => setCreditLimit(event.target.value)} /></label>
      <label>{l("copy.payment.terms.in.days.optional")}<input type="number" min="0" max="3650" value={terms} onChange={(event) => setTerms(event.target.value)} /></label>
      <button type="submit" disabled={saving}>{l(saving ? "copy.saving" : "copy.create.account")}</button>
    </form>}
    <form className="filter-bar" onSubmit={applyFilters}>
      <label>{l("copy.status")}<select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">{l("copy.all")}</option><option value="ACTIVE">{i18next.t('status.active', { ns: 'common', lng: locale })}</option><option value="INACTIVE">{i18next.t('status.inactive', { ns: 'common', lng: locale })}</option>
      </select></label>
      <label>{l("copy.type")}<select value={accountType} onChange={(event) => setAccountType(event.target.value)}>
        <option value="">{l("copy.all")}</option>{accountTypes.map((type) => <option key={type} value={type}>{arAccountLabel(type, locale)}</option>)}
      </select></label>
      <label>{l("copy.name.or.external.id")}<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button type="submit">{l("copy.filter")}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l("copy.loading.ar.accounts")}</p>}
    {result && <>
      <p className="notice">{i18next.t('arAccounts.pageSummary', { ns: 'common', lng: locale, count: result.total, page: result.page })}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((account) =>
        <Link className="panel finance-refund-row" to={`/finance/ar/${account.id}`} key={account.id}>
          <strong>#{account.id} · {account.name}</strong>
          <span>{arAccountLabel(account.accountType, locale)} · {arAccountStatusLabel(account.status, locale)} · {account.currency}</span>
          <span>{l("copy.outstanding.balance")} {money(account.outstanding, account.currency, locale)}</span>
        </Link>)}</div> : <p className="notice">{l("copy.no.ar.accounts.match.these.filters")}</p>}
      <div className="pager">
        <button type="button" disabled={filters.page === 1} onClick={() => movePage(filters.page - 1)}>{l("copy.previous")}</button>
        <span>{filters.page}</span>
        <button type="button" disabled={!result.hasNext} onClick={() => movePage(filters.page + 1)}>{l("copy.next")}</button>
      </div>
    </>}
  </section>
}
