import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getArAccount,
  getArStatement,
  transferFolioToAr,
  collectArCash,
  type ArAccountView,
  type ArEntry,
} from '../features/finance/ar-expense-api'
import type { Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useCashPostingReadiness } from '../features/finance/use-cash-posting-readiness'
import { arAccountLabel, arAccountStatusLabel, arEntryLabel, fundingSourceLabel } from '../i18n/business-labels'

export function ArAccountDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.finance_detail_copy', lng: locale }), [locale])
  const id = Number(useParams().id)
  const [account, setAccount] = useState<ArAccountView | null>(null)
  const [statement, setStatement] = useState<Page<ArEntry> | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [folioId, setFolioId] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [requestKey, setRequestKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [cashReadinessReload, setCashReadinessReload] = useState(0)
  const cash = useCashPostingReadiness(reload + cashReadinessReload)
  const [cashAmount, setCashAmount] = useState('')
  const [cashRequestKey, setCashRequestKey] = useState('')
  const [confirmCash, setConfirmCash] = useState(false)

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id < 1) return
    let active = true
    Promise.all([getArAccount(id), getArStatement(id, page)])
      .then(([detail, entries]) => {
        if (active) {
          setAccount(detail)
          setStatement(entries)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.ar.account"))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, page, reload, l])

  function prepareTransfer(event: FormEvent) {
    event.preventDefault()
    if (!Number.isSafeInteger(Number(folioId)) || Number(amount) <= 0) return
    setRequestKey(crypto.randomUUID())
    setConfirming(true)
  }

  async function confirmTransfer() {
    if (saving || !requestKey) return
    setSaving(true)
    setError('')
    try {
      const entry = await transferFolioToAr(id, Number(folioId), Number(amount), reason.trim(), requestKey)
      setNotice(`Folio #${entry.folioId}${l("copy.transferred.to.ar.ledger.entry")}${entry.id}`)
      setConfirming(false)
      setFolioId('')
      setAmount('')
      setReason('')
      setRequestKey('')
      setPage(1)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.folio.ar.transfer.failed"))
    } finally {
      setSaving(false)
    }
  }

  function prepareCash(event: FormEvent) {
    event.preventDefault()
    if (Number(cashAmount) <= 0) return
    setCashRequestKey(crypto.randomUUID())
    setConfirmCash(true)
  }

  async function recordCash() {
    if (saving || !cashRequestKey) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const entry = await collectArCash(id, Number(cashAmount), cashRequestKey)
      setNotice(`${l("copy.cash.collection.recorded.in.ar.ledger.entry")}${entry.id}${l("copy.review.the.cashier.shift")}`)
      setConfirmCash(false)
      setCashAmount('')
      setCashRequestKey('')
      setPage(1)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      const failure = cause instanceof Error ? cause.message : l("copy.cash.collection.failed")
      setConfirmCash(false)
      setCashAmount('')
      setCashRequestKey('')
      setPage(1)
      setCashReadinessReload((value) => value + 1)

      try {
        const [latestAccount, latestStatement] = await Promise.all([
          getArAccount(id),
          getArStatement(id, 1),
        ])
        setAccount(latestAccount)
        setStatement(latestStatement)
        setError(`${failure}${l("copy.the.latest.balance.was.reloaded.review.it.before.retrying")}`)
      } catch {
        setError(`${failure}${l("copy.the.latest.balance.could.not.be.reloaded.refresh.before.retrying")}`)
      }
    } finally {
      setSaving(false)
    }
  }

  if (!Number.isSafeInteger(id) || id < 1) return <p className="error-banner">{l("copy.invalid.ar.account.id")}</p>

  return <section>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.arAccount', { ns: 'common', lng: locale })}</p><h2>{l("copy.ar.account")}{id}</h2>
        <Link to="/finance/ar">{l("copy.back.to.ar.accounts")}</Link> · <Link to="/finance">{l("copy.finance.workbench")}</Link></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice">{notice}</p>}
    {loading && <p className="notice">{l("copy.loading.ar.ledger")}</p>}
    {account && <>
      <div className="finance-summary">
        <div className="panel"><small>{l("copy.account")}</small><strong>{account.account.name}</strong><span>{arAccountLabel(account.account.accountType, locale)} · {arAccountStatusLabel(account.account.status, locale)}</span></div>
        <div className="panel"><small>{l("copy.outstanding.balance")}</small><strong>{money(account.outstanding, account.account.currency, locale)}</strong></div>
        <div className="panel"><small>{l("copy.remaining.credit")}</small><strong>{account.availableCredit == null ? l("copy.no.limit.set") : money(account.availableCredit, account.account.currency, locale)}</strong></div>
      </div>
      <p className="notice">{l("copy.currency")} {account.account.currency} · {l("copy.payment.terms")} {account.account.paymentTermsDays ?? l("copy.not.set")} {l("copy.days")} · {l("copy.customer.contact")} {account.account.contactName || '—'}</p>
      <div className="finance-columns">
        <article className="panel">
          <h3>{i18next.t('decor.arTransfer', { ns: 'common', lng: locale })}</h3>
          <p>{l("copy.arTransferEligibility")}</p>
          {account.account.status === 'ACTIVE' ? <form className="form-grid" onSubmit={prepareTransfer}>
            <label>{i18next.t('label.folio', { ns: 'common', lng: locale })} ID<input type="number" required min="1" value={folioId} onChange={(event) => setFolioId(event.target.value)} /></label>
            <label>{l("copy.transfer.amount")}<input type="number" required min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
            <label className="wide">{l("copy.reason")}<input maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
            <button type="submit" disabled={saving}>{l("copy.review.transfer")}</button>
          </form> : <p className="warning-banner">{l("copy.this.account.is.inactive.and.cannot.receive.new.transfers")}</p>}
          {confirming && <div className="warning-banner">
            <p>{l("copy.confirm.transfer.of.folio")}{folioId}{l("copy.amount.infix")}{money(Number(amount), account.account.currency, locale)}{l("copy.to.this.ar.account")}</p>
            <div className="actions">
              <button type="button" disabled={saving} onClick={() => setConfirming(false)}>{l("copy.cancel")}</button>
              <button type="button" disabled={saving} onClick={() => void confirmTransfer()}>{l(saving ? "copy.submitting" : "copy.confirm.transfer")}</button>
            </div>
          </div>}
        </article>
        <article className="panel">
          <h3>{l("copy.cash.collection")}</h3>
          <p>{l("copy.cashCollectionRequirements")}</p>
          <p className="notice">{cash.loading ? l("copy.checking.your.cashier.shift") : cash.error || !cash.shiftId
            ? cash.error || l("copy.you.have.no.active.cashier.shift")
            : `${l("copy.my.shift")}${cash.shiftId} · ${cash.currency} · ${l("copy.expected.cash")} ${cash.expected == null ? l("copy.loading") : money(cash.expected, cash.currency || account.account.currency, locale)}`}</p>
          {account.outstanding > 0 && cash.shiftId && cash.currency === account.account.currency &&
            <form className="form-grid" onSubmit={prepareCash}>
            <label>{l("copy.cash.received")}<input type="number" required min="0.01" step="0.01" max={account.outstanding}
              value={cashAmount} onChange={(event) => setCashAmount(event.target.value)} /></label>
            <button type="submit" disabled={saving}>{l("copy.review.cash.collection")}</button>
          </form>}
          {cash.shiftId && cash.currency !== account.account.currency &&
            <p className="warning-banner">{l("copy.the.cash.drawer.currency.differs.from.the.ar.account")}</p>}
          {confirmCash && <div className="warning-banner">
            <p>{l("copy.confirm.receipt.of")}{money(Number(cashAmount), account.account.currency, locale)}{l("copy.cash.this.creates.cashier.and.ar.collection.records")}</p>
            <div className="actions">
              <button type="button" disabled={saving} onClick={() => setConfirmCash(false)}>{l("copy.back")}</button>
              <button type="button" disabled={saving} onClick={() => void recordCash()}>{l(saving ? "copy.submitting" : "copy.confirm.cash.received")}</button>
            </div>
          </div>}
          <p>{l("copy.unsupportedArCollectionChannels")}</p>
          <Link to="/cashier">{l("copy.view.my.cashier.shifts")}</Link>
        </article>
      </div>
      <article className="panel ar-statement">
        <h3>{l("copy.ar.ledger")}</h3>
        {statement?.items.length ? statement.items.map((entry) => <div className="record-row" key={entry.id}>
          <strong>#{entry.id} · {arEntryLabel(entry.entryType, locale)} · {money(entry.amount, entry.currency, locale)}</strong>
          <span>{l("copy.business.date")} {entry.postingBusinessDate} · {dateTime(entry.occurredAt, locale)}</span>
          {entry.folioId && <Link to={`/finance/folios/${entry.folioId}`}>{i18next.t('label.folio', { ns: 'common', lng: locale })} #{entry.folioId}</Link>}
          {entry.paymentMethod && <small>{fundingSourceLabel(entry.paymentMethod, locale)} · {entry.externalReference || l("copy.no.external.reference")}</small>}
          {entry.reason && <small>{entry.reason}</small>}
        </div>) : <p className="notice">{l("copy.no.ar.entries.yet")}</p>}
        {statement && <div className="pager">
          <button type="button" disabled={page === 1} onClick={() => { setLoading(true); setPage(page - 1) }}>{l("copy.previous")}</button>
          <span>{page} / {Math.max(1, Math.ceil(statement.total / statement.pageSize))}</span>
          <button type="button" disabled={!statement.hasNext} onClick={() => { setLoading(true); setPage(page + 1) }}>{l("copy.next")}</button>
        </div>}
      </article>
    </>}
  </section>
}
