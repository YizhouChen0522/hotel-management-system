import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listDepositSettlements, type DepositSettlementRow, type Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

export function DepositSettlementsPage() {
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Settlement 读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [status, kind, appliedBooking, page, reload])

  function search(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setLoading(true)
    setAppliedBooking(bookingId)
  }

  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · DEPOSIT SETTLEMENT</p><h2>Deposit Settlement</h2><p>外部退款义务仅在实际退款完成后按原流程确认。</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button>
    </div>
    <form className="filter-bar" onSubmit={search}>
      <label>状态<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">全部</option><option value="0">待外部退款</option><option value="1">已处理</option></select></label>
      <label>类型<select value={kind} onChange={(event) => { setKind(event.target.value); setPage(1) }}><option value="">全部</option><option value="REFUND">REFUND</option><option value="FORFEIT">FORFEIT</option></select></label>
      <label>Booking ID<input type="number" min="1" value={bookingId} onChange={(event) => setBookingId(event.target.value)} /></label>
      <button type="submit">筛选</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">正在读取 Settlement…</p>}
    {result && <><p className="notice">共 {result.total} 条 · 第 {result.page} 页</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((item) => <Link className="panel finance-refund-row" to={`/finance/deposit-settlements/${item.id}`} key={item.id}>
        <strong>Settlement #{item.id} · {item.kind} · {money(item.amount, item.currency)}</strong>
        <span>Booking #{item.bookingId} · Deposit #{item.accountId}</span>
        <span>来源 {item.sourceChannels || '历史渠道未知'} · {item.status === 0 ? '待外部处理' : '已处理'}</span>
        <small>{dateTime(item.createTime)}</small>
      </Link>)}</div> : <p className="notice">没有符合条件的 Settlement。</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>上一页</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>下一页</button></div>
    </>}
  </section>
}
