import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../lib/api/client'
import { getRoomBoard } from '../features/front-desk/front-desk-api'
import { roomStatusLabel, roomStatuses } from '../features/front-desk/room-status'
import type { RoomBoard, RoomBoardItem } from '../types/front-desk'
import { useLocale } from '../i18n/useLocale'
import { useRoomBoardText } from '../features/front-desk/room-board-messages'

function turnoverLabel(room: RoomBoardItem, t: ReturnType<typeof useRoomBoardText>) {
  if (room.turnoverId == null) return t('noTurnover')
  if (room.turnoverStatus === 0) return t('unclaimed')
  if (room.turnoverStatus === 1) return t('cleaning')
  if (room.turnoverStatus === 2 && room.inspectionStatus === 1) return t('done')
  if (room.turnoverStatus === 2) return t('inspection')
  if (room.turnoverStatus === 3) return t('cancelled')
  return t('unknownTurnover')
}

function RoomCard({ room }: { room: RoomBoardItem }) {
  const { locale } = useLocale()
  const t = useRoomBoardText()
  return (
    <article className="room-board-card">
      <div className="room-board-heading">
        <div><small>{room.roomTypeName} · {room.floor} {t('floor')}</small><h3>{room.roomNumber}</h3></div>
        <span className={`room-status room-${room.roomStatus}`}>{roomStatusLabel(room.roomStatus, locale)}</span>
      </div>
      <div className="room-board-facts">
        {room.roomStatus === 4 && room.stayId != null && <>
          <span>{t('inHouse')}: {room.primaryGuest || t('guestUnknown')}</span>
          <span>Stay #{room.stayId} · {t('checkout')} {room.plannedCheckout || t('unknown')}</span>
        </>}
        {room.upcomingBookingId != null && <span>{t('nextArrival')}: {room.nextArrival} · Booking #{room.upcomingBookingId}</span>}
        <span>{t('latestTurnover')}: {turnoverLabel(room, t)}</span>
        {room.blockingWorkOrderCount > 0 && (
          <span className="attention-text">{room.blockingWorkOrderCount} {t('blockingOrders')}: {room.blockingWorkOrder || t('viewTasks')}</span>
        )}
      </div>
      <div className="room-board-links">
        {room.stayId != null && <Link to={`/stays/${room.stayId}`}>{t('viewStay')}</Link>}
        {room.currentBookingId != null && <Link to={`/reservations/${room.currentBookingId}`}>{t('viewBooking')}</Link>}
        {room.upcomingBookingId != null && <Link to={`/reservations/${room.upcomingBookingId}`}>{t('viewReservation')}</Link>}
        {room.blockingWorkOrderCount > 0 && <Link to={`/work-orders?roomId=${room.roomId}`}>{t('viewBlockers')}</Link>}
        {room.blockingWorkOrderId != null && <Link to={`/work-orders/${room.blockingWorkOrderId}`}>{t('openBlocker')}</Link>}
        {(room.roomStatus === 3 || room.turnoverId != null || room.blockingWorkOrderCount > 0) && (
          <Link to={`/housekeeping?roomId=${room.roomId}`}>{t('viewHousekeeping')}</Link>
        )}
      </div>
    </article>
  )
}

export function RoomBoardPage() {
  const { locale } = useLocale()
  const t = useRoomBoardText()
  const [params, setParams] = useSearchParams()
  const [board, setBoard] = useState<RoomBoard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [floor, setFloor] = useState('')
  const status = params.get('status') || ''
  const focusedRoomId = params.get('roomId') || ''

  useEffect(() => {
    const controller = new AbortController()
    getRoomBoard(controller.signal)
      .then((value) => { setBoard(value); setError('') })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setBoard(null)
        setError(cause instanceof ApiError && cause.status === 403
          ? t('noAccess')
          : locale === 'en' ? t('loadFailed') : cause instanceof Error ? cause.message : t('loadFailed'))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload, locale, t])

  const rooms = useMemo(() => board?.rooms || [], [board])
  const types = useMemo(() => Array.from(new Map(rooms.map((room) => [room.roomTypeId, room.roomTypeName])).entries()), [rooms])
  const floors = useMemo(() => Array.from(new Set(rooms.map((room) => room.floor))).sort((a, b) => a - b), [rooms])
  const filtered = useMemo(() => rooms.filter((room) =>
    (status === '' || room.roomStatus === Number(status))
    && (focusedRoomId === '' || room.roomId === Number(focusedRoomId))
    && (search.trim() === '' || room.roomNumber.toLowerCase().includes(search.trim().toLowerCase()))
    && (type === '' || room.roomTypeId === Number(type))
    && (floor === '' || room.floor === Number(floor))), [rooms, status, focusedRoomId, search, type, floor])

  return (
    <section>
      <div className="page-heading">
        <div><p className="kicker">FRONT DESK · ROOMS</p><h2>Room Board</h2><p>{t('intro')}</p></div>
        <div className="actions">
          <Link to="/rooms/timeline">{t('timeline')}</Link>
          <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t('refresh')}</button>
        </div>
      </div>
      {loading && !board && <p className="notice">{t('loading')}</p>}
      {loading && board && <p className="notice">{t('refreshing')}</p>}
      {error && <p className="error-banner" role="alert">{error}</p>}
      {board && <>
        <p className="workflow-note">{t('businessDate')} {board.time.businessDate} · {t('hotelDate')} {board.time.hotelDate} · {board.time.businessDateStatus} · {rooms.length} {t('rooms')}</p>
        {board.time.businessDateStatus !== 'CURRENT' && (
          <p className="warning-banner" role="alert">{t('timeWarning')}: {board.time.reason || board.time.businessDateStatus}</p>
        )}
        <div className="room-board-filters">
          <div className="room-status-filters" aria-label={t('filters')}>
            {roomStatuses.map((option) => (
              <button key={option.value} type="button" className={status === option.value ? 'selected' : ''}
                onClick={() => setParams(option.value ? { status: option.value } : {})}>
                {option.value ? roomStatusLabel(Number(option.value), locale) : t('all')}
              </button>
            ))}
          </div>
          <div className="filter-bar">
            <label>{t('roomSearch')}<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('roomPlaceholder')} /></label>
            <label>{t('roomType')}<select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">{t('allTypes')}</option>
              {types.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>{t('floors')}<select value={floor} onChange={(event) => setFloor(event.target.value)}>
              <option value="">{t('allFloors')}</option>
              {floors.map((value) => <option key={value} value={value}>{value} {t('floor')}</option>)}
            </select></label>
          </div>
        </div>
        <p className="room-board-count">{t('showing')} {filtered.length} / {rooms.length} {t('rooms')}</p>
        {focusedRoomId && <button type="button" onClick={() => setParams({})}>{t('showAll')}</button>}
        {filtered.length === 0 ? <p className="notice">{t('empty')}</p> : (
          <div className="room-board-grid">{filtered.map((room) => <RoomCard key={room.roomId} room={room} />)}</div>
        )}
      </>}
    </section>
  )
}
