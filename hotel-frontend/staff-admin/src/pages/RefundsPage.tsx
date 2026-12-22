import { useLocale } from '../i18n/useLocale'
import { financeDetailText } from '../features/finance/finance-detail-copy'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { getRefunds, processRefund, type Page, type RefundRow } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

export function RefundsPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => financeDetailText(locale, value), [locale])
  const statusLabel: Record<number, string> = { 0: l('待审核'), 1: l('成功'), 2: l('失败') }
  const { session } = useAuth()
  const canOpenOperations = session?.roles.some((role) => ['MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canReadFinance = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const [status, setStatus] = useState('0')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<RefundRow> | null>(null)
  const [selected, setSelected] = useState<RefundRow | null>(null)
  const [decision, setDecision] = useState<'confirm' | 'fail' | null>(null)
  const [reason, setReason] = useState('')
  const [requestKey, setRequestKey] = useState(() => `finance-${crypto.randomUUID()}`)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getRefunds(status, type, page)
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('退款读取失败')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [status, type, page, reload, l])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected || !decision || !reason.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await processRefund(selected, decision, reason.trim(), requestKey)
      setSelected(null)
      setDecision(null)
      setReason('')
      setRequestKey(`finance-${crypto.randomUUID()}`)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('退款处理失败；请刷新核对后重试'))
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · REFUNDS</p><h2>{l('退款管理')}</h2><p>{l('客户申请的钱包退款由授权员工审核；原支付渠道退款遵循各自业务流程。')}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button>
    </div>
    <div className="filter-bar">
      <label>{l('状态')}<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">{l('全部')}</option><option value="0">{l('待审核')}</option><option value="1">{l('成功')}</option><option value="2">{l('失败')}</option></select></label>
      <label>{l('来源')}<select value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option value="">{l('全部')}</option><option value="FOLIO_WALLET">{l('Folio 钱包')}</option><option value="DEPOSIT_WALLET">{l('Deposit 钱包')}</option></select></label>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l('正在读取退款…')}</p>}
    {result && <>
      <p className="notice">{locale === 'en' ? `${result.total} refunds · page ${result.page}` : `共 ${result.total} 笔 · 第 ${result.page} 页`}</p>
      {result.items.length ? <div className="finance-refund-list">{result.items.map((item) => <button className="panel finance-refund-row" type="button" key={`${item.type}-${item.id}`} onClick={() => { setSelected(item); setDecision(null); setReason(''); setRequestKey(`finance-${crypto.randomUUID()}`) }}>
        <strong>#{item.id} · {l(item.type === 'FOLIO_WALLET' ? 'Folio 钱包' : 'Deposit 钱包')}</strong>
        <span>Booking #{item.bookingId}{item.folioId ? ` · Folio #${item.folioId}` : ''}</span>
        <span>{money(item.amount, item.currency, locale)} · {statusLabel[item.status]}</span>
        <small>{item.requesterName || `${l('用户 #')}${item.requestedBy}`} · {dateTime(item.createTime, locale)}</small>
      </button>)}</div> : <p className="notice">{l('没有符合条件的退款。')}</p>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setLoading(true); setPage(page - 1) }}>{l('上一页')}</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setLoading(true); setPage(page + 1) }}>{l('下一页')}</button></div>
    </>}
    {selected && <article className="panel finance-detail">
      <div className="actions"><h3>{l('退款 #')}{selected.id}</h3><button type="button" onClick={() => { setSelected(null); setDecision(null) }}>{l('关闭详情')}</button></div>
      <p>{l('来源：')}{selected.type} · Booking #{selected.bookingId}{selected.folioId ? ` · Folio #${selected.folioId}` : ''}</p>
      <p>{l('金额：')}<strong>{money(selected.amount, selected.currency, locale)}</strong> · {l('目的地：')}{selected.destination} · {l('状态：')}{statusLabel[selected.status]}</p>
      <p>{l('申请人：')}{selected.requesterName || `#${selected.requestedBy}`} · {l('申请时间：')}{dateTime(selected.createTime, locale)}</p>
      <p>{l('申请原因：')}{selected.reason}</p>
      {selected.processedBy && <p>{l('处理人：')}{selected.processorName || `#${selected.processedBy}`} · {dateTime(selected.processedTime, locale)} · {selected.processReason}</p>}
      <p>{l('入账目的地为客户钱包；原始支付可能来自多笔不同渠道，请核对原业务账单。')}</p>
      {canReadFinance
        ? <p><Link to={`/finance/bookings/${selected.bookingId}`}>{l('财务 Booking 详情')}</Link>{selected.folioId && <> · <Link to={`/finance/folios/${selected.folioId}`}>{l('财务 Folio 详情')}</Link></>}</p>
        : canOpenOperations && <p><Link to={`/reservations/${selected.bookingId}`}>{l('查看预订')}</Link></p>}
      {selected.status === 0 && <>
        <div className="actions"><button type="button" onClick={() => setDecision('confirm')}>{l('准备确认')}</button><button type="button" onClick={() => setDecision('fail')}>{l('准备拒绝')}</button></div>
        {decision && <form className="finance-confirm" onSubmit={submit}>
          <p className="warning-banner">{l(decision === 'confirm' ? '确认后将按后端规则向客户钱包入账。' : '拒绝后该申请将标记失败。')}{l('请先核对 Booking、Folio 与申请金额。')}</p>
          <label>{l('处理原因')}<textarea required maxLength={255} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="actions"><button type="button" onClick={() => setDecision(null)}>{l('取消')}</button><button type="submit" className="primary-button" disabled={busy || !reason.trim()}>{l(busy ? '处理中…' : '确认执行')}</button></div>
        </form>}
      </>}
    </article>}
  </section>
}
