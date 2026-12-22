import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getFinanceFolio, type FolioFinanceDetail } from '../features/finance/finance-api'
import { money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import { useFinanceText } from '../features/finance/finance-messages'

export function FinanceFolioPage() {
  const { locale } = useLocale()
  const t = useFinanceText()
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
      .catch((cause: unknown) => { if (active) setError(locale === 'en' ? t('folioFailed') : cause instanceof Error ? cause.message : t('folioFailed')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, locale, t])

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · FOLIO</p><h2>Folio #{id}</h2></div>
      <div className="actions"><Link to="/finance">{t('backOverview')}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t('refresh')}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : t('invalidFolio')}</p>}
    {validId && loading && <p className="notice">{t('loadingFolio')}</p>}
    {detail && <>
      <article className="panel"><h3>{t('ledgerSummary')}</h3>
        <p><Link to={`/finance/bookings/${detail.bookingId}`}>Booking #{detail.bookingId}</Link> · Stay #{detail.stayId} · {t('currency')} {currency} · {t('status')} {detail.status}</p>
        <div className="room-board-facts"><span>{t('charges')} {money(detail.totalAmount, currency, locale)}</span><span>{t('payments')} {money(detail.paidAmount, currency, locale)}</span>
          <span>{t('refunds')} {money(detail.refundedAmount, currency, locale)}</span><span>{t('arTransfer')} {money(detail.arTransferredAmount, currency, locale)}</span>
          <strong>{t('serverBalance')} {money(detail.balanceAmount, currency, locale)}</strong></div>
      </article>
      <div className="finance-columns"><article className="panel"><h3>{t('charges')}</h3>{detail.charges.length ? detail.charges.map((item) => <div className="record-row" key={item.id}>
        <strong>#{item.id} · {item.itemType} · {money(item.amount, currency, locale)}</strong><span>{item.description}</span><small>{t('businessDate')} {item.businessDate}</small>
      </div>) : <p className="notice">{t('noCharges')}</p>}</article>
      <article className="panel"><h3>{t('payments')}</h3>{detail.payments.length ? detail.payments.map((payment) => <div className="record-row" key={payment.id}>
        <strong>#{payment.id} · {payment.paymentMethod} · {money(payment.amount, currency, locale)}</strong><small>{payment.status} · {payment.businessDate}</small>
      </div>) : <p className="notice">{t('noFolioPayments')}</p>}</article></div>
      <div className="finance-columns"><article className="panel"><h3>{t('refunds')}</h3>{detail.refunds.length ? detail.refunds.map((refund) => <div className="record-row" key={refund.id}>
        <Link to="/finance/refunds">#{refund.id} · {refund.status} · {money(refund.amount, currency, locale)}</Link><span>{refund.destination} · {refund.reason}</span>
      </div>) : <p className="notice">{t('noRefunds')}</p>}</article>
      <article className="panel"><h3>{t('arTransfer')}</h3>{detail.arEntries.length ? detail.arEntries.map((entry) => <div className="record-row" key={entry.id}>
        <strong>#{entry.id} · {entry.entryType} · {money(entry.amount, entry.currency, locale)}</strong><small>{entry.postingBusinessDate}</small>
      </div>) : <p className="notice">{t('noAr')}</p>}</article></div>
      <article className="panel"><h3>{t('relatedMovements')}</h3>{detail.transactions.length ? detail.transactions.map((transaction) => <div className="record-row" key={transaction.id}>
        <strong>#{transaction.id} · {transaction.direction} · {money(transaction.amount, transaction.currency, locale)}</strong><small>{transaction.sourceType} · {transaction.businessDate}</small>
      </div>) : <p className="notice">{t('noRelatedMovements')}</p>}</article>
    </>}
  </section>
}
