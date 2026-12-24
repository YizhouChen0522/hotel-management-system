import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getFinanceFolio, type FolioFinanceDetail } from '../features/finance/finance-api'
import { money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import {
  arEntryLabel,
  financeDirectionLabel,
  financeSourceLabel,
  folioItemLabel,
  folioStatusLabel,
  fundingSourceLabel,
  paymentStatusLabel,
} from '../i18n/business-labels'


export function FinanceFolioPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.finance.finance_messages').t
  const common = useTranslation('common').t
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [detail, setDetail] = useState<FolioFinanceDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!validId) return
    let active = true
    getFinanceFolio(id)
      .then((value) => { if (active) { setDetail(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(displayError(cause, t("pair.folioFailed"), locale)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, locale, t])

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">{common('decor.financeFolio')}</p><h2>{i18next.t('label.folio', { ns: 'common' })} #{id}</h2></div>
      <div className="actions"><Link to="/finance">{t("pair.backOverview")}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t("pair.refresh")}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : t("pair.invalidFolio")}</p>}
    {validId && loading && <p className="notice">{t("pair.loadingFolio")}</p>}
    {detail && <>
      <article className="panel"><h3>{t("pair.ledgerSummary")}</h3>
        <p><Link to={`/finance/bookings/${detail.bookingId}`}>{i18next.t('label.booking', { ns: 'common' })} #{detail.bookingId}</Link> · {i18next.t('label.stay', { ns: 'common' })} #{detail.stayId} · {t("pair.currency")} {currency} · {t("pair.status")} {folioStatusLabel(detail.status, locale)}</p>
        <div className="room-board-facts"><span>{t("pair.charges")} {money(detail.totalAmount, currency, locale)}</span><span>{t("pair.payments")} {money(detail.paidAmount, currency, locale)}</span>
          <span>{t("pair.refunds")} {money(detail.refundedAmount, currency, locale)}</span><span>{t("pair.arTransfer")} {money(detail.arTransferredAmount, currency, locale)}</span>
          <strong>{t("pair.serverBalance")} {money(detail.balanceAmount, currency, locale)}</strong></div>
      </article>
      <div className="finance-columns"><article className="panel"><h3>{t("pair.charges")}</h3>{detail.charges.length ? detail.charges.map((item) => <div className="record-row" key={item.id}>
        <strong>#{item.id} · {folioItemLabel(item.itemType, locale)} · {money(item.amount, currency, locale)}</strong><span>{item.description}</span><small>{t("pair.businessDate")} {item.businessDate}</small>
      </div>) : <p className="notice">{t("pair.noCharges")}</p>}</article>
      <article className="panel"><h3>{t("pair.payments")}</h3>{detail.payments.length ? detail.payments.map((payment) => <div className="record-row" key={payment.id}>
        <strong>#{payment.id} · {fundingSourceLabel(payment.paymentMethod, locale)} · {money(payment.amount, currency, locale)}</strong><small>{paymentStatusLabel(payment.status, locale)} · {payment.businessDate}</small>
      </div>) : <p className="notice">{t("pair.noFolioPayments")}</p>}</article></div>
      <div className="finance-columns"><article className="panel"><h3>{t("pair.refunds")}</h3>{detail.refunds.length ? detail.refunds.map((refund) => <div className="record-row" key={refund.id}>
        <Link to="/finance/refunds">#{refund.id} · {paymentStatusLabel(refund.status, locale)} · {money(refund.amount, currency, locale)}</Link><span>{fundingSourceLabel(refund.destination, locale)} · {refund.reason}</span>
      </div>) : <p className="notice">{t("pair.noRefunds")}</p>}</article>
      <article className="panel"><h3>{t("pair.arTransfer")}</h3>{detail.arEntries.length ? detail.arEntries.map((entry) => <div className="record-row" key={entry.id}>
        <strong>#{entry.id} · {arEntryLabel(entry.entryType, locale)} · {money(entry.amount, entry.currency, locale)}</strong><small>{entry.postingBusinessDate}</small>
      </div>) : <p className="notice">{t("pair.noAr")}</p>}</article></div>
      <article className="panel"><h3>{t("pair.relatedMovements")}</h3>{detail.transactions.length ? detail.transactions.map((transaction) => <div className="record-row" key={transaction.id}>
        <strong>#{transaction.id} · {financeDirectionLabel(transaction.direction, locale)} · {money(transaction.amount, transaction.currency, locale)}</strong><small>{financeSourceLabel(transaction.sourceType, locale)} · {transaction.businessDate}</small>
      </div>) : <p className="notice">{t("pair.noRelatedMovements")}</p>}</article>
    </>}
  </section>
}
