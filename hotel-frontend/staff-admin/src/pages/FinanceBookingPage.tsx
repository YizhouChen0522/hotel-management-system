import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getFinanceBooking, type BookingFinanceDetail } from '../features/finance/finance-api'
import { dateTime, money, reservationStatus } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import {
  financialStatusLabel,
  fundingSourceLabel,
  reservationSourceLabel,
  settlementKindLabel,
} from '../i18n/business-labels'


export function FinanceBookingPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.finance.finance_messages').t
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [detail, setDetail] = useState<BookingFinanceDetail | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!validId) return
    let active = true
    getFinanceBooking(id)
      .then((value) => { if (active) { setDetail(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(displayError(cause, t("pair.detailFailed"), locale)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, locale, t])

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">{i18next.t('decor.financeBooking', { ns: 'common', lng: locale })}</p><h2>{i18next.t('label.booking', { ns: 'common', lng: locale })} #{id} {t("pair.bookingFacts")}</h2></div>
      <div className="actions"><Link to="/finance">{t("pair.backOverview")}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t("pair.refresh")}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : t("pair.invalidBooking")}</p>}
    {validId && loading && <p className="notice">{t("pair.loadingBooking")}</p>}
    {detail && <>
      <article className="panel finance-detail"><h3>{t("pair.contractBooking")}</h3>
        <div className="room-board-facts"><span>{t("pair.status")} {reservationStatus(detail.status, locale)}</span><span>{t("pair.source")} {reservationSourceLabel(detail.reservationSource, locale)}</span>
          <span>{t("pair.arrival")} {detail.checkInDate} · {t("pair.departure")} {detail.checkOutDate}</span>
          <span>{t("pair.contractPrice")} {money(detail.contractAmount, currency, locale)}</span>
          <span>{i18next.t('label.policy', { ns: 'common', lng: locale })} {detail.policyName || t("pair.legacyPolicy")}{detail.policyVersion ? ` · v${detail.policyVersion}` : ''}</span>
          <span>{i18next.t('label.depositAccount', { ns: 'common', lng: locale })} {detail.depositAccountId ? `#${detail.depositAccountId}` : t("pair.none")}</span>
        </div>
        {detail.folioId && <p><Link to={`/finance/folios/${detail.folioId}`}>{t("pair.viewFolio")} #{detail.folioId}</Link> · {i18next.t('label.stay', { ns: 'common', lng: locale })} #{detail.stayId}</p>}
      </article>
      <article className="panel"><h3>{t("pair.deposit")}</h3>
        {detail.depositBalance ? <div className="room-board-facts"><span>{t("pair.received")} {money(detail.depositBalance.received, currency, locale)}</span>
          <span>{t("pair.transferred")} {money(detail.depositBalance.transferred, currency, locale)}</span>
          <span>{t("pair.walletRefund")} {money(detail.depositBalance.refunded, currency, locale)}</span>
          <span>{t("pair.externalRefund")} {money(detail.depositBalance.externalRefunded, currency, locale)}</span>
          <span>{t("pair.pendingRefund")} {money(detail.depositBalance.pendingRefund, currency, locale)}</span>
          <span>{t("pair.forfeited")} {money(detail.depositBalance.forfeited, currency, locale)}</span>
          <span>{t("pair.balance")} {money(detail.depositBalance.balance, currency, locale)}</span>
        </div> : <p className="notice">{t("pair.noDeposit")}</p>}
      </article>
      <div className="finance-columns">
        <article className="panel"><h3>{t("pair.depositPayments")}</h3>{detail.depositPayments.length ? detail.depositPayments.map((payment) => <div className="record-row" key={payment.id}>
          <strong>#{payment.id} · {fundingSourceLabel(payment.paymentMethod, locale)} · {money(payment.amount, currency, locale)}</strong><small>{payment.businessDate} · {dateTime(payment.receivedTime, locale)}</small>
        </div>) : <p className="notice">{t("pair.noPayments")}</p>}</article>
        <article className="panel"><h3>{t("pair.folioTransfer")}</h3>{detail.transfers.length ? detail.transfers.map((transfer) => <div className="record-row" key={transfer.id}>
          <strong>#{transfer.id} · {money(transfer.amount, currency, locale)}</strong><Link to={`/finance/folios/${transfer.folioId}`}>{i18next.t('label.folio', { ns: 'common', lng: locale })} #{transfer.folioId}</Link><small>{transfer.businessDate}</small>
        </div>) : <p className="notice">{t("pair.noTransfers")}</p>}</article>
      </div>
      <div className="finance-columns">
        <article className="panel"><h3>{t("pair.depositRefunds")}</h3>{detail.depositRefunds.length ? detail.depositRefunds.map((refund) => <div className="record-row" key={refund.id}>
          <strong>#{refund.id} · {money(refund.amount, currency, locale)} · {t("pair.status")} {financialStatusLabel(refund.status, locale)}</strong><span>{refund.reason}</span><small>{dateTime(refund.createTime, locale)}</small>
        </div>) : <p className="notice">{t("pair.noWalletRefunds")}</p>}</article>
        <article className="panel"><h3>{t("pair.settlementTitle")}</h3>{detail.settlements.length ? detail.settlements.map((settlement) => <div className="record-row" key={settlement.id}>
          <Link to={`/finance/deposit-settlements/${settlement.id}`}>#{settlement.id} · {settlementKindLabel(settlement.kind, locale)} · {money(settlement.amount, currency, locale)}</Link>
          <small>{t("pair.status")} {financialStatusLabel(settlement.status, locale)} · {dateTime(settlement.createTime, locale)}</small>
        </div>) : <p className="notice">{t("pair.noSettlement")}</p>}</article>
      </div>
    </>}
  </section>
}
