import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/auth-context'
import { closeShift, confirmHandover, countShift, getDrawer, getDrawers, getMyShifts, getPendingHandover, getShift, getShiftMovements, getShifts, openShift, type Drawer, type Handover, type Page, type Shift, type ShiftView } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { cashierText } from '../features/finance/cashier-messages'
import { useLocale } from '../i18n/useLocale'

export function CashierPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => cashierText(locale, value), [locale])
  const { session } = useAuth()
  const [drawers, setDrawers] = useState<Drawer[]>([])
  const [drawerResult, setDrawerResult] = useState<Page<Drawer> | null>(null)
  const [drawerPage, setDrawerPage] = useState(1)
  const [shifts, setShifts] = useState<Page<Shift> | null>(null)
  const [selected, setSelected] = useState<ShiftView | null>(null)
  const [selectedCurrency, setSelectedCurrency] = useState('CNY')
  const [handover, setHandover] = useState<Handover | null>(null)
  const [movements, setMovements] = useState<Page<{ id: number; direction: string; amount: number; currency: string; movementType: string; occurredAt: string }> | null>(null)
  const [page, setPage] = useState(1)
  const [drawerId, setDrawerId] = useState('')
  const [amount, setAmount] = useState('0.00')
  const [reason, setReason] = useState('')
  const [action, setAction] = useState<'open' | 'count' | 'close' | null>(null)
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canSeeTeam = session?.roles.some((role) => ['MANAGER', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canOperate = session?.roles.some((role) => ['STAFF', 'MANAGER', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const handoverDrawerId = shifts?.items.find((shift) => shift.id === handover?.nextShiftId)?.drawerId
  const handoverCurrency = drawers.find((drawer) => drawer.id === handoverDrawerId)?.currency || 'CNY'

  useEffect(() => {
    let active = true
    Promise.all([getDrawers(drawerPage), canSeeTeam ? getShifts(page) : getMyShifts(page)])
      .then(([cashDrawers, history]) => {
        if (!active) return
        setDrawers(cashDrawers.items)
        setDrawerResult(cashDrawers)
        setShifts(history)
        setError('')
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('收银数据读取失败')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [canSeeTeam, drawerPage, page, reload, l])

  useEffect(() => {
    if (!canOperate) return
    getPendingHandover().then(setHandover).catch(() => setHandover(null))
  }, [canOperate, reload])

  async function acknowledgeHandover() {
    if (!handover || busy) return
    setBusy(true)
    try {
      await confirmHandover(handover.id)
      setHandover(await getPendingHandover())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('交接确认失败'))
    } finally {
      setBusy(false)
    }
  }

  async function selectShift(id: number) {
    try {
      const [view, rows] = await Promise.all([getShift(id), getShiftMovements(id, 1)])
      const drawer = await getDrawer(view.shift.drawerId)
      setSelected(view)
      setSelectedCurrency(drawer.currency)
      setMovements(rows)
      setAction(null)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('班次详情读取失败'))
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!action || busy) return
    setBusy(true)
    setError('')
    try {
      const view = action === 'open'
        ? await openShift(Number(drawerId), amount)
        : action === 'count'
          ? await countShift(selected!.shift.id, amount)
          : await closeShift(selected!.shift.id, amount, reason.trim())
      setSelected(view)
      setSelectedCurrency((await getDrawer(view.shift.drawerId)).currency)
      setMovements(await getShiftMovements(view.shift.id, 1))
      setAction(null)
      setReason('')
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('收银操作失败；请刷新核对班次'))
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading"><div><p className="kicker">FINANCE · CASHIER</p><h2>{l('收银工作台')}</h2><p>{l('开班、盘点、关班与交接均遵循后端营业日和现金规则。')}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l('正在读取收银数据…')}</p>}
    {handover && <article className="panel"><h3>{l('待确认现金交接 #')}{handover.id}</h3>
      <p>{l('状态')} {handover.status} · {l('与上一班现金差异')} {money(handover.differenceAmount, handoverCurrency, locale)}</p>
      {handover.status === 'OPEN' && <button type="button" disabled={busy} onClick={() => void acknowledgeHandover()}>{l('确认交接事实')}</button>}
      {handover.status === 'REVIEW_REQUIRED' && <p className="warning-banner">{l('差异需由经理按现有流程复核。')}</p>}
    </article>}
    <article className="panel"><h3>{l('钱箱')}</h3>
      {drawers.length ? drawers.map((drawer) => <div className="record-row" key={drawer.id}>
        <strong>#{drawer.id} · {drawer.name} ({drawer.code})</strong>
        <span>{drawer.currency} · {drawer.status} · {drawer.activeShiftId ? `${l('当前班次 #')}${drawer.activeShiftId}` : l('无活动班次')}</span>
        {canOperate && drawer.status === 'ACTIVE' && !drawer.activeShiftId && <button type="button" onClick={() => { setDrawerId(String(drawer.id)); setAmount('0.00'); setAction('open') }}>{l('开启班次')}</button>}
      </div>) : <p className="notice">{l('暂无可用钱箱；需由财务按正式流程建立。')}</p>}
      {drawerResult && <div className="pager"><button type="button" disabled={drawerPage===1} onClick={() => { setDrawerPage(drawerPage-1); setLoading(true) }}>{l('上一页')}</button><span>{drawerPage}</span><button type="button" disabled={!drawerResult.hasNext} onClick={() => { setDrawerPage(drawerPage+1); setLoading(true) }}>{l('下一页')}</button></div>}
    </article>
    <article className="panel"><h3>{l(canSeeTeam ? '班次历史' : '我的班次')}</h3>
      {shifts?.items.length ? shifts.items.map((shift) => <button className="finance-shift-row" type="button" key={shift.id} onClick={() => void selectShift(shift.id)}>
        <strong>{l('班次 #')}{shift.id} · {shift.status}</strong><span>{l('钱箱')} #{shift.drawerId} · {l('员工 #')}{shift.operatorUserId}</span>
        <span>{l('营业日')} {shift.openingBusinessDate} · {dateTime(shift.openedAt, locale)}</span>
      </button>) : <p className="notice">{l('暂无班次。')}</p>}
      {shifts && <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l('上一页')}</button><span>{page}</span><button type="button" disabled={!shifts.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l('下一页')}</button></div>}
    </article>
    {selected && <article className="panel finance-detail"><h3>{l('班次 #')}{selected.shift.id} · {selected.shift.status}</h3>
      <p>{l('期初')} {money(selected.shift.openingCount, selectedCurrency, locale)} · {l('后端预计结余')} {money(selected.expected, selectedCurrency, locale)} · {l('盘点')} {selected.shift.closingCount == null ? l('未盘点') : money(selected.shift.closingCount, selectedCurrency, locale)}</p>
      {selected.variance && <p className="warning-banner">{l('现金差异')} {money(selected.variance.differenceAmount, selectedCurrency, locale)} · {selected.variance.status}. {l('后续复核按现有经理流程处理。')}</p>}
      {selected.handover && <p>{l('交接 #')}{selected.handover.id} · {selected.handover.status} · {l('差异')} {money(selected.handover.differenceAmount, selectedCurrency, locale)}</p>}
      {selected.shift.operatorUserId === session?.user.id && <div className="actions">
        {selected.shift.status === 'ACTIVE' && <button type="button" onClick={() => { setAmount(String(selected.expected)); setAction('count') }}>{l('准备盘点')}</button>}
        {selected.shift.status === 'CLOSING' && <button type="button" onClick={() => { setAmount(String(selected.shift.closingCount ?? selected.expected)); setAction('close') }}>{l('准备关班')}</button>}
      </div>}
      <h3>{l('现金流水')}</h3>
      {movements?.items.length ? movements.items.map((movement) => <div className="record-row" key={movement.id}>
        <strong>#{movement.id} · {movement.direction} · {movement.movementType}</strong>
        <span>{money(movement.amount, movement.currency, locale)}</span><small>{dateTime(movement.occurredAt, locale)}</small>
      </div>) : <p className="notice">{l('本班次暂无现金流水。')}</p>}
    </article>}
    {action && <form className="panel finance-confirm" onSubmit={submit}>
      <h3>{action === 'open' ? `${l('开启班次')} · ${l('钱箱')} #${drawerId}` : l(action === 'count' ? '确认盘点金额' : '确认关班')}</h3>
      <p className="warning-banner">{l('请核对实际现金；系统按后端账本计算预计结余和差异。')}</p>
      <label>{l('实际现金金额')}<input type="number" min="0" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      {action === 'close' && <label>{l('差异原因（有差异时必填）')}<textarea maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
      <div className="actions"><button type="button" onClick={() => setAction(null)}>{l('取消')}</button><button type="submit" className="primary-button" disabled={busy || !amount}>{l(busy ? '处理中…' : '确认执行')}</button></div>
    </form>}
  </section>
}
