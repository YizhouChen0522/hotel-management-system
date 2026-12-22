import { useLocale } from '../i18n/useLocale'
import { financeDetailText } from '../features/finance/finance-detail-copy'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getArAccount,
  getArStatement,
  transferFolioToAr,
  collectArCash,
  type ArAccountView,
  type ArEntry,
} from '../features/finance/ar-expense-api'
import type { Page } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useCashPostingReadiness } from '../features/finance/use-cash-posting-readiness'

export function ArAccountDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => financeDetailText(locale, value), [locale])
  const id = Number(useParams().id)
  const [account, setAccount] = useState<ArAccountView | null>(null)
  const [statement, setStatement] = useState<Page<ArEntry> | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [folioId, setFolioId] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [requestKey, setRequestKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [cashReadinessReload, setCashReadinessReload] = useState(0)
  const cash = useCashPostingReadiness(reload + cashReadinessReload)
  const [cashAmount, setCashAmount] = useState('')
  const [cashRequestKey, setCashRequestKey] = useState('')
  const [confirmCash, setConfirmCash] = useState(false)

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id < 1) return
    let active = true
    Promise.all([getArAccount(id), getArStatement(id, page)])
      .then(([detail, entries]) => {
        if (active) {
          setAccount(detail)
          setStatement(entries)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : l('AR 账户读取失败'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, page, reload, l])

  function prepareTransfer(event: FormEvent) {
    event.preventDefault()
    if (!Number.isSafeInteger(Number(folioId)) || Number(amount) <= 0) return
    setRequestKey(crypto.randomUUID())
    setConfirming(true)
  }

  async function confirmTransfer() {
    if (saving || !requestKey) return
    setSaving(true)
    setError('')
    try {
      const entry = await transferFolioToAr(id, Number(folioId), Number(amount), reason.trim(), requestKey)
      setNotice(`Folio #${entry.folioId}${l("已按后端规则转入 AR，流水 #")}${entry.id}`)
      setConfirming(false)
      setFolioId('')
      setAmount('')
      setReason('')
      setRequestKey('')
      setPage(1)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('Folio AR Transfer 失败'))
    } finally {
      setSaving(false)
    }
  }

  function prepareCash(event: FormEvent) {
    event.preventDefault()
    if (Number(cashAmount) <= 0) return
    setCashRequestKey(crypto.randomUUID())
    setConfirmCash(true)
  }

  async function recordCash() {
    if (saving || !cashRequestKey) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const entry = await collectArCash(id, Number(cashAmount), cashRequestKey)
      setNotice(`${l("现金收款已记入 AR 流水 #")}${entry.id}${l("，请核对 Cashier 班次。")}`)
      setConfirmCash(false)
      setCashAmount('')
      setCashRequestKey('')
      setPage(1)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      const failure = cause instanceof Error ? cause.message : l('现金收款失败')
      setConfirmCash(false)
      setCashAmount('')
      setCashRequestKey('')
      setPage(1)
      setCashReadinessReload((value) => value + 1)

      try {
        const [latestAccount, latestStatement] = await Promise.all([
          getArAccount(id),
          getArStatement(id, 1),
        ])
        setAccount(latestAccount)
        setStatement(latestStatement)
        setError(`${failure}${l("；已重新读取最新应收余额，请核对后再操作。")}`)
      } catch {
        setError(`${failure}${l("；最新余额回读失败，请使用刷新按钮核对后再操作。")}`)
      }
    } finally {
      setSaving(false)
    }
  }

  if (!Number.isSafeInteger(id) || id < 1) return <p className="error-banner">{l('AR 账户编号无效。')}</p>

  return <section>
    <div className="page-heading">
      <div><p className="kicker">FINANCE · AR ACCOUNT</p><h2>{l("AR 账户 #")}{id}</h2>
        <Link to="/finance/ar">{l('← 返回应收账户')}</Link> · <Link to="/finance">{l('财务工作台')}</Link></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice">{notice}</p>}
    {loading && <p className="notice">{l('正在读取 AR 账本…')}</p>}
    {account && <>
      <div className="finance-summary">
        <div className="panel"><small>{l('账户')}</small><strong>{account.account.name}</strong><span>{account.account.accountType} · {account.account.status}</span></div>
        <div className="panel"><small>{l('应收余额')}</small><strong>{money(account.outstanding, account.account.currency, locale)}</strong></div>
        <div className="panel"><small>{l('剩余授信')}</small><strong>{account.availableCredit == null ? l('未设置上限') : money(account.availableCredit, account.account.currency, locale)}</strong></div>
      </div>
      <p className="notice">{l("币种")} {account.account.currency} · {l("账期")} {account.account.paymentTermsDays ?? l("未设置")} {l("天")} · {l("客户联系人")} {account.account.contactName || '—'}</p>
      <div className="finance-columns">
        <article className="panel">
          <h3>Folio → AR Transfer</h3>
          <p>{l('仅转入后端确认的未结清 Folio 余额；授信、币种及营业日由后端重新核验。')}</p>
          {account.account.status === 'ACTIVE' ? <form className="form-grid" onSubmit={prepareTransfer}>
            <label>Folio ID<input type="number" required min="1" value={folioId} onChange={(event) => setFolioId(event.target.value)} /></label>
            <label>{l('转入金额')}<input type="number" required min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
            <label className="wide">{l('原因')}<input maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
            <button type="submit" disabled={saving}>{l('准备转入')}</button>
          </form> : <p className="warning-banner">{l('账户未启用，不能新增转入。')}</p>}
          {confirming && <div className="warning-banner">
            <p>{l("确认将 Folio #")}{folioId}{l(" 的 ")}{money(Number(amount), account.account.currency, locale)}{l(" 转入本 AR 账户？")}</p>
            <div className="actions">
              <button type="button" disabled={saving} onClick={() => setConfirming(false)}>{l('取消')}</button>
              <button type="button" disabled={saving} onClick={() => void confirmTransfer()}>{l(saving ? '提交中…' : '确认转入')}</button>
            </div>
          </div>}
        </article>
        <article className="panel">
          <h3>{l('现金收款')}</h3>
          <p>{l('仅在本人有效 Cashier 班次中记录已经实际收到的现金。班次、币种、余额和营业日由后端核验。')}</p>
          <p className="notice">{cash.loading ? l('正在核对本人班次…') : cash.error || !cash.shiftId
            ? cash.error || l('本人没有 ACTIVE Cashier 班次。')
            : `${l('本人班次 #')}${cash.shiftId} · ${cash.currency} · ${l('预计现金')} ${cash.expected == null ? l('读取中') : money(cash.expected, cash.currency || account.account.currency, locale)}`}</p>
          {account.outstanding > 0 && cash.shiftId && cash.currency === account.account.currency &&
            <form className="form-grid" onSubmit={prepareCash}>
            <label>{l('已收现金金额')}<input type="number" required min="0.01" step="0.01" max={account.outstanding}
              value={cashAmount} onChange={(event) => setCashAmount(event.target.value)} /></label>
            <button type="submit" disabled={saving}>{l('准备现金收款')}</button>
          </form>}
          {cash.shiftId && cash.currency !== account.account.currency &&
            <p className="warning-banner">{l('当前钱箱币种与 AR 账户不符。')}</p>}
          {confirmCash && <div className="warning-banner">
            <p>{l("确认已实际收到 ")}{money(Number(cashAmount), account.account.currency, locale)}{l(" 现金？此操作将产生 Cashier 流水和 AR 收款记录。")}</p>
            <div className="actions">
              <button type="button" disabled={saving} onClick={() => setConfirmCash(false)}>{l('返回')}</button>
              <button type="button" disabled={saving} onClick={() => void recordCash()}>{l(saving ? '提交中…' : '确认已收现金')}</button>
            </div>
          </div>}
          <p>{l('Provider、Wallet 和其他离线渠道缺少本业务的可信收款流程，后端拒绝直接确认。AR Credit 仍只读。')}</p>
          <Link to="/cashier">{l('查看我的 Cashier 班次')}</Link>
        </article>
      </div>
      <article className="panel ar-statement">
        <h3>{l('应收流水')}</h3>
        {statement?.items.length ? statement.items.map((entry) => <div className="record-row" key={entry.id}>
          <strong>#{entry.id} · {entry.entryType} · {money(entry.amount, entry.currency, locale)}</strong>
          <span>{l('营业日')} {entry.postingBusinessDate} · {dateTime(entry.occurredAt, locale)}</span>
          {entry.folioId && <Link to={`/finance/folios/${entry.folioId}`}>Folio #{entry.folioId}</Link>}
          {entry.paymentMethod && <small>{entry.paymentMethod} · {entry.externalReference || l('无外部编号')}</small>}
          {entry.reason && <small>{entry.reason}</small>}
        </div>) : <p className="notice">{l('暂无应收流水。')}</p>}
        {statement && <div className="pager">
          <button type="button" disabled={page === 1} onClick={() => { setLoading(true); setPage(page - 1) }}>{l('上一页')}</button>
          <span>{page} / {Math.max(1, Math.ceil(statement.total / statement.pageSize))}</span>
          <button type="button" disabled={!statement.hasNext} onClick={() => { setLoading(true); setPage(page + 1) }}>{l('下一页')}</button>
        </div>}
      </article>
    </>}
  </section>
}
