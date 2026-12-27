import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { getRefunds, processRefund, type Page, type RefundRow } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { fundingSourceLabel } from '../i18n/business-labels'

export function RefundsPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.finance_detail_copy', lng: locale }), [locale])
  const statusLabel: Record<number, string> = { 0: l("copy.pending.review"), 1: l("copy.succeeded"), 2: l("copy.failed") }
  const { session } = useAuth()
  const canOpenOperations = session?.roles.some((role) => ['MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canReadFinance = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const [status, setStatus] = useState('0')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<RefundRow> | null>(null)
  const [selected, setSelected] = useState<RefundRow | null>(null)
  const [decision, setDecision] = useState<'confirm' | 'fail' | null>(null)
  const [reason, setReason] = useState('')
  const [requestKey, setRequestKey] = useState(() => `finance-${crypto.randomUUID()}`)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getRefunds(status, type, page)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.refunds")) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [status, type, page, reload, l])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected || !decision || !reason.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await processRefund(selected, decision, reason.trim(), requestKey)
      setSelected(null)
      setDecision(null)
      setReason('')
      setRequestKey(`finance-${crypto.randomUUID()}`)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.refund.action.failed.refresh.and.review.before.retrying"))
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading"><div><p className="kicker">{i18next.t('decor.refunds', { ns: 'common', lng: locale })}</p><h2>{l("copy.refund.management")}</h2><p>{l("refund.channelWorkflowGuidance")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    <div className="filter-bar">
      <label>{l("copy.status")}<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">{l("copy.all")}</option><option value="0">{l("copy.pending.review")}</option><option value="1">{l("copy.succeeded")}</option><option value="2">{l("copy.failed")}</option></select></label>
      <label>{l("copy.source")}<select value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option value="">{l("copy.all")}</option><option value="FOLIO_WALLET">{l("copy.folio.wallet")}</option><option value="DEPOSIT_WALLET">{l("copy.deposit.wallet")}</option></select></label>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l("copy.loading.refunds")}</p>}
    {result && <>
      <p className="notice">{i18next.t('list.refundsPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((item) => <button className="panel finance-refund-row" type="button" key={`${item.type}-${item.id}`} onClick={() => { setSelected(item); setDecision(null); setReason(''); setRequestKey(`finance-${crypto.randomUUID()}`) }}>
        <strong>#{item.id} · {l(item.type === 'FOLIO_WALLET' ? "copy.folio.wallet" : "copy.deposit.wallet")}</strong>
        <span>{i18next.t('label.booking', { ns: 'common', lng: locale })} #{item.bookingId}{item.folioId ? ` · Folio #${item.folioId}` : ''}</span>
        <span>{money(item.amount, item.currency, locale)} · {statusLabel[item.status]}</span>
        <small>{item.requesterName || `${l("copy.user")}${item.requestedBy}`} · {dateTime(item.createTime, locale)}</small>
      </button>)}</div> : <p className="notice">{l("copy.no.refunds.match.these.filters")}</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setLoading(true); setPage(page - 1) }}>{l("copy.previous")}</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setLoading(true); setPage(page + 1) }}>{l("copy.next")}</button></div>
    </>}
    {selected && <article className="panel finance-detail">
      <div className="actions"><h3>{l("copy.refund")}{selected.id}</h3><button type="button" onClick={() => { setSelected(null); setDecision(null) }}>{l("copy.close.details")}</button></div>
      <p>{l("copy.source.label")}{l(selected.type === 'FOLIO_WALLET' ? "copy.folio.wallet" : "copy.deposit.wallet")} · {i18next.t('label.booking', { ns: 'common', lng: locale })} #{selected.bookingId}{selected.folioId ? ` · Folio #${selected.folioId}` : ''}</p>
      <p>{l("copy.amount.label")}<strong>{money(selected.amount, selected.currency, locale)}</strong> · {l("copy.destination")}{fundingSourceLabel(selected.destination, locale)} · {l("copy.status.label")}{statusLabel[selected.status]}</p>
      <p>{l("copy.requested.by")}{selected.requesterName || `#${selected.requestedBy}`} · {l("copy.requested.at")}{dateTime(selected.createTime, locale)}</p>
      <p>{l("copy.request.reason")}{selected.reason}</p>
      {selected.processedBy && <p>{l("copy.processed.by")}{selected.processorName || `#${selected.processedBy}`} · {dateTime(selected.processedTime, locale)} · {selected.processReason}</p>}
      <p>{l("refund.walletDestinationGuidance")}</p>
      {canReadFinance
        ? <p><Link to={`/finance/bookings/${selected.bookingId}`}>{l("copy.booking.finance.details")}</Link>{selected.folioId && <> · <Link to={`/finance/folios/${selected.folioId}`}>{l("copy.folio.finance.details")}</Link></>}</p>
        : canOpenOperations && <p><Link to={`/reservations/${selected.bookingId}`}>{l("copy.view.booking")}</Link></p>}
      {selected.status === 0 && <>
        <div className="actions"><button type="button" onClick={() => setDecision('confirm')}>{l("copy.review.confirmation")}</button><button type="button" onClick={() => setDecision('fail')}>{l("copy.review.rejection")}</button></div>
        {decision && <form className="finance-confirm" onSubmit={submit}>
          <p className="warning-banner">{l(decision === 'confirm' ? "copy.confirmation.will.credit.the.customer.wallet.under.server.rules" : "copy.rejection.will.mark.the.request.failed")}{l("copy.review.the.booking.folio.and.requested.amount.first")}</p>
          <label>{l("copy.processing.reason")}<textarea required maxLength={255} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="actions"><button type="button" onClick={() => setDecision(null)}>{l("copy.cancel")}</button><button type="submit" className="primary-button" disabled={busy || !reason.trim()}>{l(busy ? "copy.processing" : "copy.confirm.action")}</button></div>
        </form>}
      </>}
    </article>}
  </section>
}
