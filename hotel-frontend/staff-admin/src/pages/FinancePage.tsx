import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getExceptions, getOverview, getSettlements, type Overview, type Page, type Settlement } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import { useFinanceText } from '../features/finance/finance-messages'

type FinanceException = { sourceType: string; sourceId: number; reason: string; status: string }

export function FinancePage() {
  const { locale } = useLocale()
  const t = useFinanceText()
  const [overview, setOverview] = useState<Overview | null>(null)
  const [settlements, setSettlements] = useState<Page<Settlement> | null>(null)
  const [exceptions, setExceptions] = useState<Page<FinanceException> | null>(null)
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
        if (active) setError(locale === 'en' ? t('overviewFailed') : cause instanceof Error ? cause.message : t('overviewFailed'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload, locale, t])

  return <section>
    <div className="page-heading">
      <div><p className="kicker">FINANCE · OPERATIONS</p><h2>{t('overview')}</h2><p>{t('overviewIntro')}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t('refresh')}</button>
    </div>
    <div className="actions">
      <Link to="/finance/ar">{t('ar')}</Link>
      <Link to="/finance/expenses">{t('expenses')}</Link>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{t('loadingOverview')}</p>}
    {overview && <>
      <p className={overview.businessDateStatus === 'CURRENT' ? 'notice' : 'warning-banner'}>
        {t('businessDate')} {overview.businessDate} · {
          overview.businessDateStatus === 'CURRENT'
            ? t('current')
            : overview.businessDateStatus === 'STALE'
              ? t('stale')
              : overview.businessDateStatus === 'BLOCKED'
                ? t('blocked')
                : overview.businessDateStatus
        }
      </p>
      <div className="finance-summary">
        <Link className="panel" to="/finance/refunds?status=0"><small>{t('pendingRefunds')}</small><strong>{overview.pendingWalletRefunds + overview.pendingDepositRefunds}</strong></Link>
        <Link className="panel" to="/finance/deposit-settlements"><small>{t('pendingSettlements')}</small><strong>{overview.pendingDepositSettlements}</strong><span>{t('settlementHint')}</span></Link>
        <div className="panel"><small>{t('outstandingFolios')}</small><strong>{overview.outstandingFolios}</strong>{overview.outstandingFolioBalances.map((total) => <span key={total.currency}>{t('due')} {money(total.dueAmount, total.currency, locale)} · {t('credit')} {money(total.creditAmount, total.currency, locale)}</span>)}</div>
        <Link className="panel" to="/cashier"><small>{t('activeShifts')}</small><strong>{overview.activeCashierShifts}</strong></Link>
        <Link className="panel" to="/finance/gateway-settlements"><small>{t('exceptions')}</small><strong>{overview.financeExceptions}</strong></Link>
      </div>
      <div className="finance-columns">
        <article className="panel"><h3>{t('pendingSettlements')}</h3>
          {settlements?.items.length ? settlements.items.map((item) => <div className="record-row" key={item.id}>
            <Link to={`/finance/deposit-settlements/${item.id}`}>Settlement #{item.id} · Booking #{item.bookingId}</Link>
            <strong>{money(item.amount, 'CNY', locale)} · {item.kind === 'REFUND' ? t('refund') : item.kind === 'FORFEIT' ? t('forfeit') : item.kind}</strong><small>{dateTime(item.createTime, locale)}</small>
          </div>) : <p className="notice">{t('noPending')}</p>}
        </article>
        <article className="panel"><h3>{t('exceptions')}</h3>
          {exceptions?.items.length ? exceptions.items.map((item) => <div className="record-row" key={`${item.sourceType}-${item.sourceId}`}>
            {item.sourceType === 'GATEWAY_SETTLEMENT_BATCH'
              ? <Link to={`/finance/gateway-settlements/${item.sourceId}`}>{item.sourceType} #{item.sourceId}</Link>
              : <strong>{item.sourceType} #{item.sourceId}</strong>}
            <span>{item.status}</span><small>{item.reason}</small>
          </div>) : <p className="notice">{t('noExceptions')}</p>}
        </article>
      </div>
      <article className="panel finance-movements"><h3>{t('recent')}</h3>
        {overview.recentMovements.length ? overview.recentMovements.map((item) => <div className="record-row" key={item.id}>
          <span>#{item.id} · {item.direction} · {item.sourceType} #{item.sourceId}</span>
          <strong>{money(item.amount, item.currency, locale)}</strong><small>{item.businessDate} · {dateTime(item.occurredAt, locale)}</small>
        </div>) : <p className="notice">{t('noMovements')}</p>}
      </article>
    </>}
  </section>
}
