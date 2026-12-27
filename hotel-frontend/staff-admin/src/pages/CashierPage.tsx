import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/auth-context'
import { closeShift, confirmHandover, countShift, getDrawer, getDrawers, getMyShifts, getPendingHandover, getShift, getShiftMovements, getShifts, openShift, type Drawer, type Handover, type Page, type Shift, type ShiftView } from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'

import { useLocale } from '../i18n/useLocale'
import { cashMovementLabel, cashierStatusLabel, financeDirectionLabel } from '../i18n/business-labels'

export function CashierPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.finance.cashier_messages', lng: locale }), [locale])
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.cashier.data")) })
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
      setError(cause instanceof Error ? cause.message : l("copy.could.not.confirm.handover"))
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
      setError(cause instanceof Error ? cause.message : l("copy.could.not.load.shift.details"))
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
      setError(cause instanceof Error ? cause.message : l("copy.cashier.action.failed.refresh.and.review.the.shift"))
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading"><div><p className="kicker">{i18next.t('decor.cashier', { ns: 'common', lng: locale })}</p><h2>{l("copy.cashier.workbench")}</h2><p>{l("cashier.businessDateRules")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading && <p className="notice">{l("copy.loading.cashier.data")}</p>}
    {handover && <article className="panel"><h3>{l("copy.cash.handover.awaiting.confirmation")}{handover.id}</h3>
      <p>{l("copy.status")} {cashierStatusLabel(handover.status, locale)} · {l("copy.difference.from.previous.shift")} {money(handover.differenceAmount, handoverCurrency, locale)}</p>
      {handover.status === 'OPEN' && <button type="button" disabled={busy} onClick={() => void acknowledgeHandover()}>{l("copy.confirm.handover")}</button>}
      {handover.status === 'REVIEW_REQUIRED' && <p className="warning-banner">{l("copy.a.manager.must.review.the.difference.through.the.existing.process")}</p>}
    </article>}
    <article className="panel"><h3>{l("copy.cash.drawer")}</h3>
      {drawers.length ? drawers.map((drawer) => <div className="record-row" key={drawer.id}>
        <strong>#{drawer.id} · {drawer.name} ({drawer.code})</strong>
        <span>{drawer.currency} · {cashierStatusLabel(drawer.status, locale)} · {drawer.activeShiftId ? `${l("copy.current.shift")}${drawer.activeShiftId}` : l("copy.no.active.shift")}</span>
        {canOperate && drawer.status === 'ACTIVE' && !drawer.activeShiftId && <button type="button" onClick={() => { setDrawerId(String(drawer.id)); setAmount('0.00'); setAction('open') }}>{l("copy.open.shift")}</button>}
      </div>) : <p className="notice">{l("cashier.noAvailableDrawer")}</p>}
      {drawerResult && <div className="pager"><button type="button" disabled={drawerPage===1} onClick={() => { setDrawerPage(drawerPage-1); setLoading(true) }}>{l("copy.previous")}</button><span>{drawerPage}</span><button type="button" disabled={!drawerResult.hasNext} onClick={() => { setDrawerPage(drawerPage+1); setLoading(true) }}>{l("copy.next")}</button></div>}
    </article>
    <article className="panel"><h3>{l(canSeeTeam ? "copy.shift.history" : "copy.my.shifts")}</h3>
      {shifts?.items.length ? shifts.items.map((shift) => <button className="finance-shift-row" type="button" key={shift.id} onClick={() => void selectShift(shift.id)}>
        <strong>{l("copy.shift")}{shift.id} · {cashierStatusLabel(shift.status, locale)}</strong><span>{l("copy.cash.drawer")} #{shift.drawerId} · {l("copy.employee")}{shift.operatorUserId}</span>
        <span>{l("copy.business.date")} {shift.openingBusinessDate} · {dateTime(shift.openedAt, locale)}</span>
      </button>) : <p className="notice">{l("copy.no.shifts.found")}</p>}
      {shifts && <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l("copy.previous")}</button><span>{page}</span><button type="button" disabled={!shifts.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l("copy.next")}</button></div>}
    </article>
    {selected && <article className="panel finance-detail"><h3>{l("copy.shift")}{selected.shift.id} · {cashierStatusLabel(selected.shift.status, locale)}</h3>
      <p>{l("copy.opening.count")} {money(selected.shift.openingCount, selectedCurrency, locale)} · {l("copy.expected.balance")} {money(selected.expected, selectedCurrency, locale)} · {l("copy.counted")} {selected.shift.closingCount == null ? l("copy.not.counted") : money(selected.shift.closingCount, selectedCurrency, locale)}</p>
      {selected.variance && <p className="warning-banner">{l("copy.cash.variance")} {money(selected.variance.differenceAmount, selectedCurrency, locale)} · {cashierStatusLabel(selected.variance.status, locale)}. {l("copy.further.review.follows.the.existing.manager.process")}</p>}
      {selected.handover && <p>{l("copy.handover")}{selected.handover.id} · {cashierStatusLabel(selected.handover.status, locale)} · {l("copy.difference")} {money(selected.handover.differenceAmount, selectedCurrency, locale)}</p>}
      {selected.shift.operatorUserId === session?.user.id && <div className="actions">
        {selected.shift.status === 'ACTIVE' && <button type="button" onClick={() => { setAmount(String(selected.expected)); setAction('count') }}>{l("copy.prepare.count")}</button>}
        {selected.shift.status === 'CLOSING' && <button type="button" onClick={() => { setAmount(String(selected.shift.closingCount ?? selected.expected)); setAction('close') }}>{l("copy.prepare.closing")}</button>}
      </div>}
      <h3>{l("copy.cash.movements")}</h3>
      {movements?.items.length ? movements.items.map((movement) => <div className="record-row" key={movement.id}>
        <strong>#{movement.id} · {financeDirectionLabel(movement.direction, locale)} · {cashMovementLabel(movement.movementType, locale)}</strong>
        <span>{money(movement.amount, movement.currency, locale)}</span><small>{dateTime(movement.occurredAt, locale)}</small>
      </div>) : <p className="notice">{l("copy.no.cash.movements.in.this.shift")}</p>}
    </article>}
    {action && <form className="panel finance-confirm" onSubmit={submit}>
      <h3>{action === 'open' ? `${l("copy.open.shift")} · ${l("copy.cash.drawer")} #${drawerId}` : l(action === 'count' ? "copy.confirm.counted.amount" : "copy.confirm.shift.closing")}</h3>
      <p className="warning-banner">{l("cashier.countingGuidance")}</p>
      <label>{l("copy.physical.cash.amount")}<input type="number" min="0" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      {action === 'close' && <label>{l("copy.variance.reason.required.if.amounts.differ")}<textarea maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
      <div className="actions"><button type="button" onClick={() => setAction(null)}>{l("copy.cancel")}</button><button type="submit" className="primary-button" disabled={busy || !amount}>{l(busy ? "copy.processing" : "copy.confirm")}</button></div>
    </form>}
  </section>
}
