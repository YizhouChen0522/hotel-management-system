import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listDepositSettlements, type DepositSettlementRow, type Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import { fundingSourceLabel, settlementKindLabel } from '../i18n/business-labels'


export function DepositSettlementsPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.finance.finance_messages').t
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
      .catch((cause: unknown) => { if (active) setError(displayError(cause, t("pair.settlementFailed"), locale)) })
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
    <div className="page-heading"><div><p className="kicker">{i18next.t('decor.depositSettlement', { ns: 'common', lng: locale })}</p><h2>{t("pair.settlementTitle")}</h2><p>{t("pair.settlementIntro")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t("pair.refresh")}</button>
    </div>
    <form className="filter-bar" onSubmit={search}>
      <label>{t("pair.status")}<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">{t("pair.all")}</option><option value="0">{t("pair.pendingExternal")}</option><option value="1">{t("pair.processed")}</option></select></label>
      <label>{t("pair.type")}<select value={kind} onChange={(event) => { setKind(event.target.value); setPage(1) }}><option value="">{t("pair.all")}</option><option value="REFUND">{t("pair.refund")}</option><option value="FORFEIT">{t("pair.forfeit")}</option></select></label>
      <label>{i18next.t('label.booking', { ns: 'common', lng: locale })} ID<input type="number" min="1" value={bookingId} onChange={(event) => setBookingId(event.target.value)} /></label>
      <button type="submit">{t("pair.filter")}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{t("pair.loadingSettlements")}</p>}
    {result && <><p className="notice">{t("pair.total")} {result.total} {t("pair.records")} · {t("pair.page")} {result.page}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((item) => <Link className="panel finance-refund-row" to={`/finance/deposit-settlements/${item.id}`} key={item.id}>
        <strong>{i18next.t('label.settlement', { ns: 'common', lng: locale })} #{item.id} · {settlementKindLabel(item.kind, locale)} · {money(item.amount, item.currency, locale)}</strong>
        <span>{i18next.t('label.booking', { ns: 'common', lng: locale })} #{item.bookingId} · {i18next.t('label.deposit', { ns: 'common', lng: locale })} #{item.accountId}</span>
        <span>{t("pair.source")} {item.sourceChannels ? fundingSourceLabel(item.sourceChannels, locale) : t("pair.unknownSource")} · {item.status === 0 ? t("pair.pendingExternal") : t("pair.processed")}</span>
        <small>{dateTime(item.createTime, locale)}</small>
      </Link>)}</div> : <p className="notice">{t("pair.noSettlements")}</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{t("pair.previous")}</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{t("pair.next")}</button></div>
    </>}
  </section>
}
