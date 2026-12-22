import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listDepositSettlements, type DepositSettlementRow, type Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import { useFinanceText } from '../features/finance/finance-messages'

export function DepositSettlementsPage() {
  const { locale } = useLocale()
  const t = useFinanceText()
  const [status, setStatus] = useState('0')
  const [kind, setKind] = useState('')
  const [bookingId, setBookingId] = useState('')
  const [appliedBooking, setAppliedBooking] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<DepositSettlementRow> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listDepositSettlements(status, kind, appliedBooking, page)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(locale === 'en' ? t('settlementFailed') : cause instanceof Error ? cause.message : t('settlementFailed')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [status, kind, appliedBooking, page, reload, locale, t])

  function search(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setLoading(true)
    setAppliedBooking(bookingId)
  }

  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · DEPOSIT SETTLEMENT</p><h2>{t('settlementTitle')}</h2><p>{t('settlementIntro')}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t('refresh')}</button>
    </div>
    <form className="filter-bar" onSubmit={search}>
      <label>{t('status')}<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">{t('all')}</option><option value="0">{t('pendingExternal')}</option><option value="1">{t('processed')}</option></select></label>
      <label>{t('type')}<select value={kind} onChange={(event) => { setKind(event.target.value); setPage(1) }}><option value="">{t('all')}</option><option value="REFUND">{t('refund')}</option><option value="FORFEIT">{t('forfeit')}</option></select></label>
      <label>Booking ID<input type="number" min="1" value={bookingId} onChange={(event) => setBookingId(event.target.value)} /></label>
      <button type="submit">{t('filter')}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{t('loadingSettlements')}</p>}
    {result && <><p className="notice">{t('total')} {result.total} {t('records')} · {t('page')} {result.page}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((item) => <Link className="panel finance-refund-row" to={`/finance/deposit-settlements/${item.id}`} key={item.id}>
        <strong>Settlement #{item.id} · {item.kind} · {money(item.amount, item.currency, locale)}</strong>
        <span>Booking #{item.bookingId} · Deposit #{item.accountId}</span>
        <span>{t('source')} {item.sourceChannels || t('unknownSource')} · {item.status === 0 ? t('pendingExternal') : t('processed')}</span>
        <small>{dateTime(item.createTime, locale)}</small>
      </Link>)}</div> : <p className="notice">{t('noSettlements')}</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{t('previous')}</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{t('next')}</button></div>
    </>}
  </section>
}
