import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getExceptions, getOverview, getSettlements, type FinanceExceptionRow, type Overview, type Page, type Settlement } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import { financeDirectionLabel, financeExceptionReasonLabel, financeSourceLabel, financeStatusLabel, settlementKindLabel } from '../i18n/business-labels'


export function FinancePage() {
  const { locale } = useLocale()
  const t = useTranslation('features.finance.finance_messages').t
  const [overview, setOverview] = useState<Overview | null>(null)
  const [settlements, setSettlements] = useState<Page<Settlement> | null>(null)
  const [exceptions, setExceptions] = useState<Page<FinanceExceptionRow> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([getOverview(), getSettlements(), getExceptions()])
      .then(([summary, pending, attention]) => {
        if (!active) return
        setOverview(summary)
        setSettlements(pending)
        setExceptions(attention)
        setError('')
      })
      .catch((cause: unknown) => {
        if (active) setError(displayError(cause, t("pair.overviewFailed"), locale))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload, locale, t])

  return <section>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.financeOperations', { ns: 'common', lng: locale })}</p><h2>{t("pair.overview")}</h2><p>{t("pair.overviewIntro")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t("pair.refresh")}</button>
    </div>
    <div className="actions">
      <Link to="/finance/ar">{t("pair.ar")}</Link>
      <Link to="/finance/expenses">{t("pair.expenses")}</Link>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{t("pair.loadingOverview")}</p>}
    {overview && <>
      <p className={overview.businessDateStatus === 'CURRENT' ? 'notice' : 'warning-banner'}>
        {t("pair.businessDate")} {overview.businessDate} · {
          overview.businessDateStatus === 'CURRENT'
            ? t("pair.current")
            : overview.businessDateStatus === 'STALE'
              ? t("pair.stale")
              : overview.businessDateStatus === 'BLOCKED'
                ? t("pair.blocked")
                : overview.businessDateStatus
        }
      </p>
      <div className="finance-summary">
        <Link className="panel" to="/finance/refunds?status=0"><small>{t("pair.pendingRefunds")}</small><strong>{overview.pendingWalletRefunds + overview.pendingDepositRefunds}</strong></Link>
        <Link className="panel" to="/finance/deposit-settlements"><small>{t("pair.pendingSettlements")}</small><strong>{overview.pendingDepositSettlements}</strong><span>{t("pair.settlementHint")}</span></Link>
        <div className="panel"><small>{t("pair.outstandingFolios")}</small><strong>{overview.outstandingFolios}</strong>{overview.outstandingFolioBalances.map((total) => <span key={total.currency}>{t("pair.due")} {money(total.dueAmount, total.currency, locale)} · {t("pair.credit")} {money(total.creditAmount, total.currency, locale)}</span>)}</div>
        <Link className="panel" to="/cashier"><small>{t("pair.activeShifts")}</small><strong>{overview.activeCashierShifts}</strong></Link>
        <Link className="panel" to="/finance/gateway-settlements"><small>{t("pair.exceptions")}</small><strong>{overview.financeExceptions}</strong></Link>
      </div>
      <div className="finance-columns">
        <article className="panel"><h3>{t("pair.pendingSettlements")}</h3>
          {settlements?.items.length ? settlements.items.map((item) => <div className="record-row" key={item.id}>
            <Link to={`/finance/deposit-settlements/${item.id}`}>{i18next.t('label.settlement', { ns: 'common', lng: locale })} #{item.id} · {i18next.t('label.booking', { ns: 'common', lng: locale })} #{item.bookingId}</Link>
            <strong>{money(item.amount, 'CNY', locale)} · {settlementKindLabel(item.kind, locale)}</strong><small>{dateTime(item.createTime, locale)}</small>
          </div>) : <p className="notice">{t("pair.noPending")}</p>}
        </article>
        <article className="panel"><h3>{t("pair.exceptions")}</h3>
          {exceptions?.items.length ? exceptions.items.map((item) => <div className="record-row" key={`${item.sourceType}-${item.sourceId}`}>
            {item.sourceType === 'GATEWAY_SETTLEMENT_BATCH'
              ? <Link to={`/finance/gateway-settlements/${item.sourceId}`}>{financeSourceLabel(item.sourceType, locale)} #{item.sourceId}</Link>
              : <strong>{financeSourceLabel(item.sourceType, locale)} #{item.sourceId}</strong>}
            <span>{financeStatusLabel(item.status, locale)}</span><small>{financeExceptionReasonLabel(item, locale)}</small>
          </div>) : <p className="notice">{t("pair.noExceptions")}</p>}
        </article>
      </div>
      <article className="panel finance-movements"><h3>{t("pair.recent")}</h3>
        {overview.recentMovements.length ? overview.recentMovements.map((item) => <div className="record-row" key={item.id}>
          <span>#{item.id} · {financeDirectionLabel(item.direction, locale)} · {financeSourceLabel(item.sourceType, locale)} #{item.sourceId}</span>
          <strong>{money(item.amount, item.currency, locale)}</strong><small>{item.businessDate} · {dateTime(item.occurredAt, locale)}</small>
        </div>) : <p className="notice">{t("pair.noMovements")}</p>}
      </article>
    </>}
  </section>
}
