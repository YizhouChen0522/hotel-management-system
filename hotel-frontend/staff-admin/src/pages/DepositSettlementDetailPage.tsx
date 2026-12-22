import { useLocale } from '../i18n/useLocale'
import { financeDetailText } from '../features/finance/finance-detail-copy'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getDepositSettlement, getProviderRefund, getRefundEligibility, refundCashSettlement, refundWalletSettlement, startProviderRefund, type DepositSettlementRow, type ProviderRefundProgress, type SettlementRefundEligibility } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

export function DepositSettlementDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => financeDetailText(locale, value), [locale])
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [row, setRow] = useState<DepositSettlementRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [providerRefund, setProviderRefund] = useState<ProviderRefundProgress | null>(null)
  const [eligibility, setEligibility] = useState<SettlementRefundEligibility | null>(null)

  async function refund() {
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      if (row.sourceChannels === 'WALLET') await refundWalletSettlement(row)
      else await refundCashSettlement(row)
      setConfirming(false)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('退款失败；Settlement 保持待处理'))
    } finally {
      setBusy(false)
    }
  }

  async function requestProviderRefund() {
    if (!row || busy) return
    setBusy(true)
    setError('')
    try {
      await startProviderRefund(row)
      setConfirming(false)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('Provider 退款发起失败'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!validId) return
    let active = true
    Promise.all([getDepositSettlement(id), getProviderRefund(id), getRefundEligibility(id)])
      .then(([value, progress, allowed]) => {
        if (active) {
          setRow(value)
          setProviderRefund(progress)
          setEligibility(allowed)
          setError('')
        }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('Settlement 详情读取失败')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, validId, reload, l])

  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · DEPOSIT SETTLEMENT</p><h2>Settlement #{id}</h2></div>
      <div className="actions"><Link to="/finance/deposit-settlements">{l('返回队列')}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : l('Settlement 编号无效')}</p>}
    {validId && loading && <p className="notice">{l('正在读取 Settlement 事实…')}</p>}
    {row && <><article className="panel finance-detail"><h3>{row.kind} · {l(row.status === 0 ? '待渠道核验' : '已处理')}</h3>
      <div className="room-board-facts"><span>Booking <Link to={`/finance/bookings/${row.bookingId}`}>#{row.bookingId}</Link></span>
        <span>Deposit Account #{row.accountId}</span><strong>{l('金额')} {money(row.amount, row.currency, locale)}</strong>
        <span>{l("收款来源")} {row.sourceChannels || l('历史渠道未知')}</span><span>{l("应退渠道")} {row.targetChannel === 'ORIGINAL_SOURCE' ? l('原收款渠道') : row.targetChannel}</span>
        <span>{l("创建者 #")}{row.createdBy} · {dateTime(row.createTime, locale)}</span>
        {row.processedBy && <span>{l("处理人：")}#{row.processedBy} · {dateTime(row.processedTime, locale)}</span>}
        {row.externalReference && <span>{l("外部参考号")} {row.externalReference}</span>}
        {row.businessDate && <span>{l("入账营业日")} {row.businessDate}</span>}
      </div>
      {row.cancellationReason && <p>{l("取消原因：")}{row.cancellationReason}</p>}
    </article>
    {row.kind === 'REFUND' && row.status === 0 && eligibility?.eligible && ['WALLET', 'CASH'].includes(eligibility.action) && <article className="panel">
      <p>{row.sourceChannels === 'WALLET'
        ? l('原钱包退款由后端核对原始扣款、客户钱包与币种，并在同一事务中入账。')
        : l('现金退款要求当前操作员有 ACTIVE Cashier Shift，后端会记录现金支出。')}</p>
      <button type="button" disabled={busy} onClick={() => setConfirming((value) => !value)}>
        {row.sourceChannels === 'WALLET' ? l('退回原客户钱包') : l('登记实际现金退款')}
      </button>
      {confirming && <div className="finance-confirm">
        <p className="warning-banner">{row.sourceChannels === 'WALLET'
          ? l('确认后会向原客户钱包入账，并产生不可删除的财务记录。')
          : l('请先确认已实际交付现金。确认后会记录 Cashier 现金支出和不可删除的财务流水。')}</p>
        <div className="actions"><button type="button" onClick={() => setConfirming(false)}>{l('取消')}</button>
          <button type="button" className="primary-button" disabled={busy} onClick={() => void refund()}>
            {l(busy ? '处理中…' : '确认实际退款')}
          </button></div>
      </div>}
    </article>}
    {row.kind === 'REFUND' && row.sourceChannels === 'MOCK' && <article className="panel">
      <h3>{l('Mock Provider 退款执行')}</h3>
      {providerRefund ? <p>{l("操作 #")}{providerRefund.id} · {providerRefund.status} · {money(providerRefund.amount, providerRefund.currency, locale)} · Provider Refund ID {providerRefund.providerRefundId || l('等待可信回执')}</p>
        : <p>{l('发起后只会生成待处理操作；只有签名验证通过的 Provider 回执才能完成退款义务。')}</p>}
      {row.status === 0 && eligibility?.eligible && providerRefund?.status !== 'PENDING' && <><button type="button" disabled={busy} onClick={() => setConfirming((value) => !value)}>{l('发起 Mock Provider 退款')}</button>
        {confirming && <div className="finance-confirm"><p>{l('此操作不会直接标记为退款成功。')}</p>
          <div className="actions"><button type="button" onClick={() => setConfirming(false)}>{l('取消')}</button>
            <button type="button" className="primary-button" disabled={busy} onClick={() => void requestProviderRefund()}>{l(busy ? '处理中…' : '确认发起')}</button></div>
        </div>}</>}
    </article>}
    {row.kind === 'REFUND' && row.status === 0 && eligibility && !eligibility.eligible && <p className="warning-banner">
      {l('暂不能执行退款：')}{eligibility.reason}{l('。义务保持待处理。')}
    </p>}
    </>}
  </section>
}
