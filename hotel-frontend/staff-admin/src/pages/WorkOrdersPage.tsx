import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getRoomBoard } from '../features/front-desk/front-desk-api'
import { dateTime } from '../features/reservation/format'
import { createWorkOrder, listWorkOrders } from '../features/work-order/work-order-api'
import { roomStatus, taskStatus, workOrderPriority, workOrderStatus } from '../features/work-order/work-order-labels'
import { ApiError } from '../lib/api/client'
import type { RoomBoardItem } from '../types/front-desk'
import type { WorkOrderFilters, WorkOrderPage } from '../types/work-order'
import { type WorkOrderListKey } from '../i18n/keys'
import { useLocale } from '../i18n/useLocale'

function filterState(roomId: string): WorkOrderFilters {
  return { status: '', roomId, severity: '', assigneeId: '', query: '' }
}

export function WorkOrdersPage() {
  const [params] = useSearchParams()
  const roomFromLink = params.get('roomId') || ''
  return <WorkOrdersContent key={roomFromLink} roomFromLink={roomFromLink} />
}

function WorkOrdersContent({ roomFromLink }: { roomFromLink: string }) {
  const { locale } = useLocale()
  const t = useCallback((key: WorkOrderListKey) => i18next.t(key, { ns: 'features.work_order.list_messages', lng: locale }), [locale])
  const navigate = useNavigate()
  const [filters, setFilters] = useState<WorkOrderFilters>(() => filterState(roomFromLink))
  const [applied, setApplied] = useState<WorkOrderFilters>(() => filterState(roomFromLink))
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<WorkOrderPage | null>(null)
  const [rooms, setRooms] = useState<RoomBoardItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [roomId, setRoomId] = useState(roomFromLink)
  const [damageType, setDamageType] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState('MEDIUM')
  const [blocking, setBlocking] = useState(true)
  const [requestKey] = useState(() => `staff-${crypto.randomUUID()}`)

  useEffect(() => {
    const controller = new AbortController()
    listWorkOrders(applied, page, controller.signal)
      .then((value) => { setResult(value); setError('') })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setResult(null)
        setError(cause instanceof ApiError && cause.status === 403
          ? t("pair.noAccess")
          : cause instanceof Error ? cause.message : t("pair.readFailed"))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [applied, page, reload, t])

  useEffect(() => {
    const controller = new AbortController()
    getRoomBoard(controller.signal)
      .then((value) => setRooms(value.rooms))
      .catch(() => { /* The list remains usable if room choices cannot be read. */ })
    return () => controller.abort()
  }, [])

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setPage(1)
    setApplied({ ...filters })
  }

  async function submitWorkOrder(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const created = await createWorkOrder({
        roomId: Number(roomId),
        requestKey,
        damageType: damageType.trim(),
        description: description.trim(),
        severity,
        blocksRoomRelease: blocking,
      })
      navigate(`/work-orders/${created.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("pair.createFailed"))
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.maintenance', { ns: 'common' })}</p><h2>{t("pair.title")}</h2><p>{t("pair.intro")}</p></div>
      <div className="actions">
        <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t("pair.refresh")}</button>
        <button type="button" className="primary-button" onClick={() => setCreating((value) => !value)}>{t(creating ? "pair.closeForm" : "pair.create")}</button>
      </div>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {creating && <form className="panel form-grid work-order-create" onSubmit={submitWorkOrder}>
      <h3>{t("pair.report")}</h3>
      <label>{t("pair.room")}<select required value={roomId} onChange={(event) => setRoomId(event.target.value)}>
        <option value="">{t("pair.chooseRoom")}</option>
        {rooms.map((room) => <option key={room.roomId} value={room.roomId}>{room.roomNumber} · {room.roomTypeName} · {roomStatus(room.roomStatus, locale)}</option>)}
      </select></label>
      <label>{t("pair.priority")}<select value={severity} onChange={(event) => setSeverity(event.target.value)}>
        <option value="LOW">{t("pair.low")}</option><option value="MEDIUM">{t("pair.medium")}</option><option value="HIGH">{t("pair.high")}</option><option value="CRITICAL">{t("pair.critical")}</option>
      </select></label>
      <label className="wide">{t("pair.issueTitle")}<input required maxLength={80} value={damageType} onChange={(event) => setDamageType(event.target.value)} placeholder={t("pair.issueExample")} /></label>
      <label className="wide">{t("pair.description")}<textarea required maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label className="wide work-order-check"><input type="checkbox" checked={blocking} onChange={(event) => setBlocking(event.target.checked)} />{t("pair.blocksRelease")}</label>
      <div className="wide actions"><button type="submit" className="primary-button" disabled={busy || !roomId}>{t(busy ? "pair.submitting" : "pair.create")}</button></div>
    </form>}
    <form className="filter-bar" onSubmit={applyFilters}>
      <label>{t("pair.status")}<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
        <option value="">{t("pair.all")}</option><option value="0">{t("pair.pending")}</option><option value="1">{t("pair.completed")}</option><option value="2">{t("pair.cancelled")}</option>
      </select></label>
      <label>{t("pair.room")}<select value={filters.roomId} onChange={(event) => setFilters({ ...filters, roomId: event.target.value })}>
        <option value="">{t("pair.allRooms")}</option>{rooms.map((room) => <option key={room.roomId} value={room.roomId}>{room.roomNumber}</option>)}
      </select></label>
      <label>{t("pair.priority")}<select value={filters.severity} onChange={(event) => setFilters({ ...filters, severity: event.target.value })}>
        <option value="">{t("pair.all")}</option><option value="0">{t("pair.low")}</option><option value="1">{t("pair.medium")}</option><option value="2">{t("pair.high")}</option><option value="3">{t("pair.critical")}</option>
      </select></label>
      <label>{t("pair.assigneeId")}<input type="number" min="1" value={filters.assigneeId} onChange={(event) => setFilters({ ...filters, assigneeId: event.target.value })} placeholder={t("pair.userId")} /></label>
      <label>{t("pair.keyword")}<input maxLength={80} value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder={t("pair.keywordHint")} /></label>
      <button type="submit">{t("pair.filter")}</button>
    </form>
    {loading && <p className="notice">{t(result ? "pair.refreshing" : "pair.loading")}</p>}
    {result && <>
      <p className="room-board-count">{i18next.t('list.workOrdersPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</p>
      {result.items.length === 0 ? <p className="notice">{t("pair.empty")}</p> : <div className="work-order-list">
        {result.items.map((item) => <Link className="work-order-row" to={`/work-orders/${item.id}`} key={item.id}>
          <div className="work-order-row-main"><strong>#{item.id} · {item.damageType}</strong><span>{t("pair.room")} {item.roomNumber} · {item.roomTypeName}</span><span>{item.description}</span></div>
          <div className="work-order-row-meta"><strong>{workOrderStatus(item.status, locale)} · {taskStatus(item.taskStatus, locale)}</strong><span>{t("pair.priority")} {workOrderPriority(item.severity, locale)}{item.blocksRoomRelease ? ` · ${t("pair.blocksRelease")}` : ''}</span><span>{t("pair.assignee")} {item.assignees || t("pair.unassigned")}</span><span>{t("pair.created")} {dateTime(item.createTime, locale)} · {t("pair.updated")} {dateTime(item.updateTime, locale)}</span></div>
        </Link>)}
      </div>}
      <div className="pager"><button type="button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>{t("pair.previous")}</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>{t("pair.next")}</button></div>
    </>}
    {!result && !loading && !error && <p className="notice">{t("pair.noData")}</p>}
  </section>
}
