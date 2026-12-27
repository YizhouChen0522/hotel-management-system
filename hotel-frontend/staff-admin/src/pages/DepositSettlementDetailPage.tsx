import { i18next } from '../i18n/instance'
import { fundingSourceLabel, paymentStatusLabel, settlementKindLabel } from '../i18n/business-labels'
import { useLocale } from '../i18n/useLocale'

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getDepositSettlement, getProviderRefund, getRefundEligibility, refundCashSettlement, refundWalletSettlement, startProviderRefund, type DepositSettlementRow, type ProviderRefundProgress, type SettlementRefundEligibility } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

export function DepositSettlementDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.finance_detail_copy', lng: locale }), [locale])
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [row, setRow] = useState<DepositSettlementRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [providerRefund, setProviderRefund] = useState<ProviderRefundProgress | null>(null)
  const [eligibility, setEligibility] = useState<SettlementRefundEligibility | null>(null)

  async function refund() {
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      if (row.sourceChannels === 'WALLET') await refundWalletSettlement(row)
      else await refundCashSettlement(row)
      setConfirming(false)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.refund.failed.the.settlement.remains.pending"))
    } finally {
      setBusy(false)
    }
  }

  async function requestProviderRefund() {
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      await startProviderRefund(row)
      setConfirming(false)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.could.not.start.provider.refund"))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!validId) return
    let active = true
    Promise.all([getDepositSettlement(id), getProviderRefund(id), getRefundEligibility(id)])
      .then(([value, progress, allowed]) => {
        if (active) {
          setRow(value)
          setProviderRefund(progress)
          setEligibility(allowed)
          setError('')
        }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.settlement.details")) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, l])

  return <section>
    <div className="page-heading"><div><p className="kicker">{i18next.t('decor.depositSettlement', { ns: 'common', lng: locale })}</p><h2>{i18next.t('label.settlement', { ns: 'common', lng: locale })} #{id}</h2></div>
      <div className="actions"><Link to="/finance/deposit-settlements">{l("copy.back.to.queue")}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : l("copy.invalid.settlement.id")}</p>}
    {validId && loading && <p className="notice">{l("copy.loading.settlement.facts")}</p>}
    {row && <><article className="panel finance-detail"><h3>{settlementKindLabel(row.kind, locale)} · {l(row.status === 0 ? "copy.awaiting.channel.verification" : "copy.processed")}</h3>
      <div className="room-board-facts"><span>{i18next.t('label.booking', { ns: 'common', lng: locale })} <Link to={`/finance/bookings/${row.bookingId}`}>#{row.bookingId}</Link></span>
        <span>{i18next.t('label.depositAccount', { ns: 'common', lng: locale })} #{row.accountId}</span><strong>{l("copy.amount")} {money(row.amount, row.currency, locale)}</strong>
        <span>{l("copy.original.payment.channels")} {row.sourceChannels ? fundingSourceLabel(row.sourceChannels, locale) : l("copy.historical.channel.unknown")}</span><span>{l("copy.refund.channel")} {fundingSourceLabel(row.targetChannel, locale)}</span>
        <span>{l("copy.creator.id")}{row.createdBy} · {dateTime(row.createTime, locale)}</span>
        {row.processedBy && <span>{l("copy.processed.by")}#{row.processedBy} · {dateTime(row.processedTime, locale)}</span>}
        {row.externalReference && <span>{l("copy.external.reference")} {row.externalReference}</span>}
        {row.businessDate && <span>{l("copy.posting.business.date")} {row.businessDate}</span>}
      </div>
      {row.cancellationReason && <p>{l("copy.cancellation.reason")}{row.cancellationReason}</p>}
    </article>
    {row.kind === 'REFUND' && row.status === 0 && eligibility?.eligible && ['WALLET', 'CASH'].includes(eligibility.action) && <article className="panel">
      <p>{row.sourceChannels === 'WALLET'
        ? l("copy.walletRefundAuthority")
        : l("deposit.cashShiftRequirement")}</p>
      <button type="button" disabled={busy} onClick={() => setConfirming((value) => !value)}>
        {row.sourceChannels === 'WALLET' ? l("copy.refund.original.customer.wallet") : l("copy.record.actual.cash.refund")}
      </button>
      {confirming && <div className="finance-confirm">
        <p className="warning-banner">{row.sourceChannels === 'WALLET'
          ? l("deposit.walletCreditConfirmation")
          : l("deposit.cashHandoverConfirmation")}</p>
        <div className="actions"><button type="button" onClick={() => setConfirming(false)}>{l("copy.cancel")}</button>
          <button type="button" className="primary-button" disabled={busy} onClick={() => void refund()}>
            {l(busy ? "copy.processing" : "copy.confirm.actual.refund")}
          </button></div>
      </div>}
    </article>}
    {row.kind === 'REFUND' && row.sourceChannels === 'MOCK' && <article className="panel">
      <h3>{l("copy.mock.provider.refund.execution")}</h3>
      {providerRefund ? <p>{l("copy.operation")}{providerRefund.id} · {paymentStatusLabel(providerRefund.status, locale)} · {money(providerRefund.amount, providerRefund.currency, locale)} · {i18next.t('label.providerRefundId', { ns: 'common', lng: locale })} {providerRefund.providerRefundId || l("copy.awaiting.trusted.callback")}</p>
        : <p>{l("deposit.providerPendingGuidance")}</p>}
      {row.status === 0 && eligibility?.eligible && providerRefund?.status !== 'PENDING' && <><button type="button" disabled={busy} onClick={() => setConfirming((value) => !value)}>{l("copy.start.mock.provider.refund")}</button>
        {confirming && <div className="finance-confirm"><p>{l("copy.this.action.does.not.immediately.mark.the.refund.successful")}</p>
          <div className="actions"><button type="button" onClick={() => setConfirming(false)}>{l("copy.cancel")}</button>
            <button type="button" className="primary-button" disabled={busy} onClick={() => void requestProviderRefund()}>{l(busy ? "copy.processing" : "copy.confirm.start")}</button></div>
        </div>}</>}
    </article>}
    {row.kind === 'REFUND' && row.status === 0 && eligibility && !eligibility.eligible && <p className="warning-banner">
      {l("copy.refund.currently.blocked")}{eligibility.reason}{l("copy.obligation.remains.pending.suffix")}
    </p>}
    </>}
  </section>
}
