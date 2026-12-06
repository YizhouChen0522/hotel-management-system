import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getGatewayBatch, listGatewayBatches, reconcileGatewayBatch, type GatewayBatch, type GatewayDetail, type Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

export function GatewaySettlementsPage() {
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<GatewayBatch> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listGatewayBatches(page)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '网关批次读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, reload])

  return <section><div className="page-heading"><div><p className="kicker">FINANCE · GATEWAY</p><h2>网关结算批次</h2></div>
    <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button></div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">正在读取结算批次…</p>}
    {result && <><p className="notice">共 {result.total} 条 · 第 {page} 页</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((batch) => <Link className="panel finance-refund-row" key={batch.id} to={`/finance/gateway-settlements/${batch.id}`}>
        <strong>Batch #{batch.id} · {batch.provider} / {batch.providerBatchId}</strong>
        <span>{batch.status} · 对账 {batch.reconciliationStatus}</span>
        <span>申报 {money(batch.declaredGross, batch.currency)} · 核算 {money(batch.calculatedGross, batch.currency)}</span>
        {batch.exceptionReason && <small>{batch.exceptionReason}</small>}
      </Link>)}</div> : <p className="notice">暂无结算批次。</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>上一页</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>下一页</button></div>
    </>}
  </section>
}

export function GatewaySettlementDetailPage() {
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [detail, setDetail] = useState<GatewayDetail | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!validId) return
    let active = true
    getGatewayBatch(id)
      .then((value) => { if (active) { setDetail(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '网关批次详情读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload])

  async function reconcile() {
    if (!detail || busy) return
    setBusy(true)
    setError('')
    try {
      await reconcileGatewayBatch(id, `finance-${crypto.randomUUID()}`)
      setConfirming(false)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '重新对账失败')
    } finally {
      setBusy(false)
    }
  }

  const batch = detail?.batch
  return <section><div className="page-heading"><div><p className="kicker">FINANCE · GATEWAY</p><h2>Batch #{id}</h2></div><Link to="/finance/gateway-settlements">返回批次列表</Link></div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : 'Batch 编号无效'}</p>}
    {validId && loading && <p className="notice">正在读取网关对账事实…</p>}
    {batch && detail && <><article className="panel finance-detail"><h3>{batch.provider} / {batch.providerBatchId}</h3>
      <p>{batch.status} · {batch.reconciliationStatus} · 营业日 {batch.postingBusinessDate}</p>
      <p>申报 {money(batch.declaredGross, batch.currency)} · 已核算 {money(batch.calculatedGross, batch.currency)}</p>
      {batch.exceptionReason && <p className="warning-banner">{batch.exceptionReason}</p>}
      <p>外部付款：{detail.payout ? `#${detail.payout.id} · ${detail.payout.status}` : '未确认'}</p>
      {batch.status === 'EXCEPTION' && <><button type="button" onClick={() => setConfirming((value) => !value)}>准备重新对账</button>
        {confirming && <div className="finance-confirm"><p>仅在外部来源事实已核对或修正后重跑既有对账。此操作不会直接确认付款。</p>
          <div className="actions"><button type="button" onClick={() => setConfirming(false)}>取消</button><button type="button" className="primary-button" disabled={busy} onClick={() => void reconcile()}>按现有规则重新对账</button></div></div>}
      </>}
    </article>
    <div className="finance-columns"><article className="panel"><h3>Provider 明细</h3>{detail.items.map((item) => <div className="record-row" key={item.id}>
      <strong>#{item.id} · {item.status} · {money(item.grossAmount, batch.currency)}</strong><span>{item.sourceType} #{item.sourceId}</span><small>{item.exceptionReason || '已匹配'}</small>
    </div>)}</article><article className="panel"><h3>对账历史</h3>{detail.reconciliationHistory.map((attempt) => <div className="record-row" key={attempt.id}>
      <strong>第 {attempt.attemptNo} 次 · {attempt.status}</strong><span>{attempt.exceptionReason || '已匹配'}</span><small>{dateTime(attempt.createTime)}</small>
    </div>)}</article></div></>}
  </section>
}
