import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'
import { financeSourceLabel, gatewayStatusText, settlementReasonLabel } from '../i18n/business-labels'
import { displayError } from '../i18n/error-display'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getGatewayBatch, listGatewayBatches, reconcileGatewayBatch, type GatewayBatch, type GatewayDetail, type Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

export function GatewaySettlementsPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.finance_detail_copy', lng: locale }), [locale])
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<GatewayBatch> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listGatewayBatches(page)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(displayError(cause, l("copy.could.not.load.gateway.batches"), locale)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, reload, l, locale])

  return <section><div className="page-heading"><div><p className="kicker">{i18next.t('decor.gateway', { ns: 'common', lng: locale })}</p><h2>{l("copy.gateway.settlement.batches")}</h2></div>
    <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button></div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l("copy.loading.settlement.batches")}</p>}
    {result && <><p className="notice">{i18next.t('list.recordsPage', { ns: 'common', lng: locale, count: result.total, page })}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((batch) => <Link className="panel finance-refund-row" key={batch.id} to={`/finance/gateway-settlements/${batch.id}`}>
        <strong>{i18next.t('label.batch', { ns: 'common', lng: locale })} #{batch.id} · {batch.provider} / {batch.providerBatchId}</strong>
        <span>{gatewayStatusText(locale, batch.status)} · {l("copy.reconciliation")} {gatewayStatusText(locale, batch.reconciliationStatus)}</span>
        <span>{l("copy.declared")} {money(batch.declaredGross, batch.currency, locale)} · {l("copy.calculated")} {money(batch.calculatedGross, batch.currency, locale)}</span>
        {(batch.exceptionReasonCode || batch.exceptionReason) && <small>{settlementReasonLabel(batch.exceptionReasonCode, batch.exceptionReason, locale)}</small>}
      </Link>)}</div> : <p className="notice">{l("copy.no.settlement.batches")}</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l("copy.previous")}</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l("copy.next")}</button></div>
    </>}
  </section>
}

export function GatewaySettlementDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.finance_detail_copy', lng: locale }), [locale])
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [detail, setDetail] = useState<GatewayDetail | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!validId) return
    let active = true
    getGatewayBatch(id)
      .then((value) => { if (active) { setDetail(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(displayError(cause, l("copy.could.not.load.gateway.batch.details"), locale)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, l, locale])

  async function reconcile() {
    if (!detail || busy) return
    setBusy(true)
    setError('')
    try {
      await reconcileGatewayBatch(id, `finance-${crypto.randomUUID()}`)
      setConfirming(false)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(displayError(cause, l("copy.reconciliation.retry.failed"), locale))
    } finally {
      setBusy(false)
    }
  }

  const batch = detail?.batch
  return <section><div className="page-heading"><div><p className="kicker">{i18next.t('decor.gateway', { ns: 'common', lng: locale })}</p><h2>{i18next.t('label.batch', { ns: 'common', lng: locale })} #{id}</h2></div><Link to="/finance/gateway-settlements">{l("copy.back.to.batch.list")}</Link></div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : l("copy.invalid.batch.id")}</p>}
    {validId && loading && <p className="notice">{l("copy.loading.gateway.reconciliation.facts")}</p>}
    {batch && detail && <><article className="panel finance-detail"><h3>{batch.provider} / {batch.providerBatchId}</h3>
      <p>{gatewayStatusText(locale, batch.status)} · {gatewayStatusText(locale, batch.reconciliationStatus)} · {l("copy.business.date")} {batch.postingBusinessDate}</p>
      <p>{l("copy.declared")} {money(batch.declaredGross, batch.currency, locale)} · {l("copy.calculated.status")} {money(batch.calculatedGross, batch.currency, locale)}</p>
      {(batch.exceptionReasonCode || batch.exceptionReason) && <p className="warning-banner">{settlementReasonLabel(batch.exceptionReasonCode, batch.exceptionReason, locale)}</p>}
      <p>{l("copy.external.payout")}{detail.payout ? `#${detail.payout.id} · ${gatewayStatusText(locale, detail.payout.status)}` : l("copy.unconfirmed")}</p>
      {batch.status === 'EXCEPTION' && <><button type="button" onClick={() => setConfirming((value) => !value)}>{l("copy.review.reconciliation.retry")}</button>
        {confirming && <div className="finance-confirm"><p>{l("copy.gatewayReconciliationGuidance")}</p>
          <div className="actions"><button type="button" onClick={() => setConfirming(false)}>{l("copy.cancel")}</button><button type="button" className="primary-button" disabled={busy} onClick={() => void reconcile()}>{l("copy.retry.reconciliation.under.current.rules")}</button></div></div>}
      </>}
    </article>
    <div className="finance-columns"><article className="panel"><h3>{l("copy.provider.details")}</h3>{detail.items.map((item) => <div className="record-row" key={item.id}>
      <strong>#{item.id} · {gatewayStatusText(locale, item.status)} · {money(item.grossAmount, batch.currency, locale)}</strong><span>{financeSourceLabel(item.sourceType, locale)} #{item.sourceId}</span><small>{settlementReasonLabel(item.exceptionReasonCode, item.exceptionReason, locale) || l("copy.matched")}</small>
    </div>)}</article><article className="panel"><h3>{l("copy.reconciliation.history")}</h3>{detail.reconciliationHistory.map((attempt) => <div className="record-row" key={attempt.id}>
      <strong>{i18next.t('gateway.attemptNumber', { ns: 'common', lng: locale, count: attempt.attemptNo })} · {gatewayStatusText(locale, attempt.status)}</strong><span>{settlementReasonLabel(attempt.exceptionReasonCode, attempt.exceptionReason, locale) || l("copy.matched")}</span><small>{dateTime(attempt.createTime, locale)}</small>
    </div>)}</article></div></>}
  </section>
}
