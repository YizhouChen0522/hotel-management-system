import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getExceptions, getOverview, getSettlements, type Overview, type Page, type Settlement } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

type FinanceException = { sourceType: string; sourceId: number; reason: string; status: string }

export function FinancePage() {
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
        if (active) setError(cause instanceof Error ? cause.message : '财务数据读取失败')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  return <section>
    <div className="page-heading">
      <div><p className="kicker">FINANCE · OPERATIONS</p><h2>财务工作台</h2><p>按后端营业日查看财务待办与资金记录。</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button>
    </div>
    <div className="actions">
      <Link to="/finance/ar">查看应收账款 →</Link>
      <Link to="/finance/expenses">查看费用管理 →</Link>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">正在读取财务事实…</p>}
    {overview && <>
      <p className={overview.businessDateStatus === 'CURRENT' ? 'notice' : 'warning-banner'}>
        营业日 {overview.businessDate} · {overview.businessDateStatus}
      </p>
      <div className="finance-summary">
        <Link className="panel" to="/finance/refunds?status=0"><small>待审核钱包退款</small><strong>{overview.pendingWalletRefunds + overview.pendingDepositRefunds}</strong></Link>
        <Link className="panel" to="/finance/deposit-settlements"><small>待处理 Deposit Settlement</small><strong>{overview.pendingDepositSettlements}</strong><span>核对外部退款义务</span></Link>
        <div className="panel"><small>未结清 Folio</small><strong>{overview.outstandingFolios}</strong>{overview.outstandingFolioBalances.map((total) => <span key={total.currency}>待收 {money(total.dueAmount, total.currency)} · 待退 {money(total.creditAmount, total.currency)}</span>)}</div>
        <Link className="panel" to="/cashier"><small>进行中收银班次</small><strong>{overview.activeCashierShifts}</strong></Link>
        <Link className="panel" to="/finance/gateway-settlements"><small>财务异常 / 阻塞</small><strong>{overview.financeExceptions}</strong></Link>
      </div>
      <div className="finance-columns">
        <article className="panel"><h3>待处理 Deposit Settlement</h3>
          {settlements?.items.length ? settlements.items.map((item) => <div className="record-row" key={item.id}>
            <Link to={`/finance/deposit-settlements/${item.id}`}>Settlement #{item.id} · Booking #{item.bookingId}</Link>
            <strong>{money(item.amount)} · {item.kind}</strong><small>{dateTime(item.createTime)}</small>
          </div>) : <p className="notice">暂无待处理记录。</p>}
        </article>
        <article className="panel"><h3>财务异常</h3>
          {exceptions?.items.length ? exceptions.items.map((item) => <div className="record-row" key={`${item.sourceType}-${item.sourceId}`}>
            {item.sourceType === 'GATEWAY_SETTLEMENT_BATCH'
              ? <Link to={`/finance/gateway-settlements/${item.sourceId}`}>{item.sourceType} #{item.sourceId}</Link>
              : <strong>{item.sourceType} #{item.sourceId}</strong>}
            <span>{item.status}</span><small>{item.reason}</small>
          </div>) : <p className="notice">暂无异常。</p>}
        </article>
      </div>
      <article className="panel finance-movements"><h3>最近资金记录</h3>
        {overview.recentMovements.length ? overview.recentMovements.map((item) => <div className="record-row" key={item.id}>
          <span>#{item.id} · {item.direction} · {item.sourceType} #{item.sourceId}</span>
          <strong>{money(item.amount, item.currency)}</strong><small>{item.businessDate} · {dateTime(item.occurredAt)}</small>
        </div>) : <p className="notice">暂无资金记录。</p>}
      </article>
    </>}
  </section>
}
