import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getFinanceBooking, type BookingFinanceDetail } from '../features/finance/finance-api'
import { dateTime, money, reservationStatus } from '../features/reservation/format'

export function FinanceBookingPage() {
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '财务详情读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload])

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · BOOKING</p><h2>Booking #{id} 财务事实</h2></div>
      <div className="actions"><Link to="/finance">返回财务工作台</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : 'Booking 编号无效'}</p>}
    {validId && loading && <p className="notice">正在读取预订财务事实…</p>}
    {detail && <>
      <article className="panel finance-detail"><h3>合同与预订</h3>
        <div className="room-board-facts"><span>状态 {reservationStatus(detail.status)}</span><span>来源 {detail.reservationSource}</span>
          <span>入住 {detail.checkInDate} · 离店 {detail.checkOutDate}</span>
          <span>合同价 {money(detail.contractAmount, currency)}</span>
          <span>Policy {detail.policyName || '历史未绑定'}{detail.policyVersion ? ` · v${detail.policyVersion}` : ''}</span>
          <span>Deposit Account {detail.depositAccountId ? `#${detail.depositAccountId}` : '无'}</span>
        </div>
        {detail.folioId && <p><Link to={`/finance/folios/${detail.folioId}`}>查看 Folio #{detail.folioId}</Link> · Stay #{detail.stayId}</p>}
      </article>
      <article className="panel"><h3>Reservation Deposit</h3>
        {detail.depositBalance ? <div className="room-board-facts"><span>已收 {money(detail.depositBalance.received, currency)}</span>
          <span>已转 Folio {money(detail.depositBalance.transferred, currency)}</span>
          <span>钱包退款 {money(detail.depositBalance.refunded, currency)}</span>
          <span>外部退款 {money(detail.depositBalance.externalRefunded, currency)}</span>
          <span>待退 {money(detail.depositBalance.pendingRefund, currency)}</span>
          <span>已没收 {money(detail.depositBalance.forfeited, currency)}</span>
          <span>当前余额 {money(detail.depositBalance.balance, currency)}</span>
        </div> : <p className="notice">此 Booking 没有 Reservation Deposit 账户。</p>}
      </article>
      <div className="finance-columns">
        <article className="panel"><h3>Deposit 收款</h3>{detail.depositPayments.length ? detail.depositPayments.map((payment) => <div className="record-row" key={payment.id}>
          <strong>#{payment.id} · {payment.paymentMethod} · {money(payment.amount, currency)}</strong><small>{payment.businessDate} · {dateTime(payment.receivedTime)}</small>
        </div>) : <p className="notice">无收款。</p>}</article>
        <article className="panel"><h3>Folio 转入</h3>{detail.transfers.length ? detail.transfers.map((transfer) => <div className="record-row" key={transfer.id}>
          <strong>#{transfer.id} · {money(transfer.amount, currency)}</strong><Link to={`/finance/folios/${transfer.folioId}`}>Folio #{transfer.folioId}</Link><small>{transfer.businessDate}</small>
        </div>) : <p className="notice">无转入。</p>}</article>
      </div>
      <div className="finance-columns">
        <article className="panel"><h3>Deposit 钱包退款</h3>{detail.depositRefunds.length ? detail.depositRefunds.map((refund) => <div className="record-row" key={refund.id}>
          <strong>#{refund.id} · {money(refund.amount, currency)} · 状态 {refund.status}</strong><span>{refund.reason}</span><small>{dateTime(refund.createTime)}</small>
        </div>) : <p className="notice">无钱包退款。</p>}</article>
        <article className="panel"><h3>Deposit Settlement</h3>{detail.settlements.length ? detail.settlements.map((settlement) => <div className="record-row" key={settlement.id}>
          <Link to={`/finance/deposit-settlements/${settlement.id}`}>#{settlement.id} · {settlement.kind} · {money(settlement.amount, currency)}</Link>
          <small>状态 {settlement.status} · {dateTime(settlement.createTime)}</small>
        </div>) : <p className="notice">无 Settlement。</p>}</article>
      </div>
    </>}
  </section>
}
