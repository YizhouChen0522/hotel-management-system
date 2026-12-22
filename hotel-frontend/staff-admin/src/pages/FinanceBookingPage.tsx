import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getFinanceBooking, type BookingFinanceDetail } from '../features/finance/finance-api'
import { dateTime, money, reservationStatus } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import { useFinanceText } from '../features/finance/finance-messages'

export function FinanceBookingPage() {
  const { locale } = useLocale()
  const t = useFinanceText()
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
      .catch((cause: unknown) => { if (active) setError(locale === 'en' ? t('detailFailed') : cause instanceof Error ? cause.message : t('detailFailed')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, locale, t])

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · BOOKING</p><h2>Booking #{id} {t('bookingFacts')}</h2></div>
      <div className="actions"><Link to="/finance">{t('backOverview')}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t('refresh')}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : t('invalidBooking')}</p>}
    {validId && loading && <p className="notice">{t('loadingBooking')}</p>}
    {detail && <>
      <article className="panel finance-detail"><h3>{t('contractBooking')}</h3>
        <div className="room-board-facts"><span>{t('status')} {reservationStatus(detail.status, locale)}</span><span>{t('source')} {detail.reservationSource}</span>
          <span>{t('arrival')} {detail.checkInDate} · {t('departure')} {detail.checkOutDate}</span>
          <span>{t('contractPrice')} {money(detail.contractAmount, currency, locale)}</span>
          <span>Policy {detail.policyName || t('legacyPolicy')}{detail.policyVersion ? ` · v${detail.policyVersion}` : ''}</span>
          <span>Deposit Account {detail.depositAccountId ? `#${detail.depositAccountId}` : t('none')}</span>
        </div>
        {detail.folioId && <p><Link to={`/finance/folios/${detail.folioId}`}>{t('viewFolio')} #{detail.folioId}</Link> · Stay #{detail.stayId}</p>}
      </article>
      <article className="panel"><h3>{t('deposit')}</h3>
        {detail.depositBalance ? <div className="room-board-facts"><span>{t('received')} {money(detail.depositBalance.received, currency, locale)}</span>
          <span>{t('transferred')} {money(detail.depositBalance.transferred, currency, locale)}</span>
          <span>{t('walletRefund')} {money(detail.depositBalance.refunded, currency, locale)}</span>
          <span>{t('externalRefund')} {money(detail.depositBalance.externalRefunded, currency, locale)}</span>
          <span>{t('pendingRefund')} {money(detail.depositBalance.pendingRefund, currency, locale)}</span>
          <span>{t('forfeited')} {money(detail.depositBalance.forfeited, currency, locale)}</span>
          <span>{t('balance')} {money(detail.depositBalance.balance, currency, locale)}</span>
        </div> : <p className="notice">{t('noDeposit')}</p>}
      </article>
      <div className="finance-columns">
        <article className="panel"><h3>{t('depositPayments')}</h3>{detail.depositPayments.length ? detail.depositPayments.map((payment) => <div className="record-row" key={payment.id}>
          <strong>#{payment.id} · {payment.paymentMethod} · {money(payment.amount, currency, locale)}</strong><small>{payment.businessDate} · {dateTime(payment.receivedTime, locale)}</small>
        </div>) : <p className="notice">{t('noPayments')}</p>}</article>
        <article className="panel"><h3>{t('folioTransfer')}</h3>{detail.transfers.length ? detail.transfers.map((transfer) => <div className="record-row" key={transfer.id}>
          <strong>#{transfer.id} · {money(transfer.amount, currency, locale)}</strong><Link to={`/finance/folios/${transfer.folioId}`}>Folio #{transfer.folioId}</Link><small>{transfer.businessDate}</small>
        </div>) : <p className="notice">{t('noTransfers')}</p>}</article>
      </div>
      <div className="finance-columns">
        <article className="panel"><h3>{t('depositRefunds')}</h3>{detail.depositRefunds.length ? detail.depositRefunds.map((refund) => <div className="record-row" key={refund.id}>
          <strong>#{refund.id} · {money(refund.amount, currency, locale)} · {t('status')} {refund.status}</strong><span>{refund.reason}</span><small>{dateTime(refund.createTime, locale)}</small>
        </div>) : <p className="notice">{t('noWalletRefunds')}</p>}</article>
        <article className="panel"><h3>{t('settlementTitle')}</h3>{detail.settlements.length ? detail.settlements.map((settlement) => <div className="record-row" key={settlement.id}>
          <Link to={`/finance/deposit-settlements/${settlement.id}`}>#{settlement.id} · {settlement.kind} · {money(settlement.amount, currency, locale)}</Link>
          <small>{t('status')} {settlement.status} · {dateTime(settlement.createTime, locale)}</small>
        </div>) : <p className="notice">{t('noSettlement')}</p>}</article>
      </div>
    </>}
  </section>
}
