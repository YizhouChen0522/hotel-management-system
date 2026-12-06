import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getFinanceFolio, type FolioFinanceDetail } from '../features/finance/finance-api'
import { money } from '../features/reservation/format'

export function FinanceFolioPage() {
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Folio 读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload])

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · FOLIO</p><h2>Folio #{id}</h2></div>
      <div className="actions"><Link to="/finance">返回财务工作台</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : 'Folio 编号无效'}</p>}
    {validId && loading && <p className="notice">正在读取 Folio 账务事实…</p>}
    {detail && <>
      <article className="panel"><h3>账本摘要</h3>
        <p><Link to={`/finance/bookings/${detail.bookingId}`}>Booking #{detail.bookingId}</Link> · Stay #{detail.stayId} · 币种 {currency} · 状态 {detail.status}</p>
        <div className="room-board-facts"><span>消费 {money(detail.totalAmount, currency)}</span><span>支付 {money(detail.paidAmount, currency)}</span>
          <span>退款 {money(detail.refundedAmount, currency)}</span><span>AR 转出 {money(detail.arTransferredAmount, currency)}</span>
          <strong>后端余额 {money(detail.balanceAmount, currency)}</strong></div>
      </article>
      <div className="finance-columns"><article className="panel"><h3>Charges</h3>{detail.charges.length ? detail.charges.map((item) => <div className="record-row" key={item.id}>
        <strong>#{item.id} · {item.itemType} · {money(item.amount, currency)}</strong><span>{item.description}</span><small>营业日 {item.businessDate}</small>
      </div>) : <p className="notice">暂无消费。</p>}</article>
      <article className="panel"><h3>Payments</h3>{detail.payments.length ? detail.payments.map((payment) => <div className="record-row" key={payment.id}>
        <strong>#{payment.id} · {payment.paymentMethod} · {money(payment.amount, currency)}</strong><small>{payment.status} · {payment.businessDate}</small>
      </div>) : <p className="notice">暂无支付。</p>}</article></div>
      <div className="finance-columns"><article className="panel"><h3>Refunds</h3>{detail.refunds.length ? detail.refunds.map((refund) => <div className="record-row" key={refund.id}>
        <Link to="/finance/refunds">#{refund.id} · {refund.status} · {money(refund.amount, currency)}</Link><span>{refund.destination} · {refund.reason}</span>
      </div>) : <p className="notice">暂无退款。</p>}</article>
      <article className="panel"><h3>AR Transfer</h3>{detail.arEntries.length ? detail.arEntries.map((entry) => <div className="record-row" key={entry.id}>
        <strong>#{entry.id} · {entry.entryType} · {money(entry.amount, entry.currency)}</strong><small>{entry.postingBusinessDate}</small>
      </div>) : <p className="notice">暂无 AR 记录。</p>}</article></div>
      <article className="panel"><h3>相关资金记录</h3>{detail.transactions.length ? detail.transactions.map((transaction) => <div className="record-row" key={transaction.id}>
        <strong>#{transaction.id} · {transaction.direction} · {money(transaction.amount, transaction.currency)}</strong><small>{transaction.sourceType} · {transaction.businessDate}</small>
      </div>) : <p className="notice">暂无直接关联资金记录。</p>}</article>
    </>}
  </section>
}
