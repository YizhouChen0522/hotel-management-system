import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../lib/api/client'
import { getRoomBoard } from '../features/front-desk/front-desk-api'
import { roomStatusLabel, roomStatuses } from '../features/front-desk/room-status'
import { businessDateStatusLabel } from '../i18n/business-labels'
import type { RoomBoard, RoomBoardItem } from '../types/front-desk'
import { useLocale } from '../i18n/useLocale'


function turnoverLabel(room: RoomBoardItem, t: (key: string) => string) {
  if (room.turnoverId == null) return t("pair.noTurnover")
  if (room.turnoverStatus === 0) return t("pair.unclaimed")
  if (room.turnoverStatus === 1) return t("pair.cleaning")
  if (room.turnoverStatus === 2 && room.inspectionStatus === 1) return t("pair.done")
  if (room.turnoverStatus === 2) return t("pair.inspection")
  if (room.turnoverStatus === 3) return t("pair.cancelled")
  return t("pair.unknownTurnover")
}

function RoomCard({ room }: { room: RoomBoardItem }) {
  const { locale } = useLocale()
  const t = useTranslation('features.front_desk.room_board_messages').t
  return (
    <article className="room-board-card">
      <div className="room-board-heading">
        <div><small>{room.roomTypeName} · {room.floor} {t("pair.floor")}</small><h3>{room.roomNumber}</h3></div>
        <span className={`room-status room-${room.roomStatus}`}>{roomStatusLabel(room.roomStatus, locale)}</span>
      </div>
      <div className="room-board-facts">
        {room.roomStatus === 4 && room.stayId != null && <>
          <span>{t("pair.inHouse")}: {room.primaryGuest || t("pair.guestUnknown")}</span>
          <span>{i18next.t('label.stay', { ns: 'common', lng: locale })} #{room.stayId} · {t("pair.checkout")} {room.plannedCheckout || t("pair.unknown")}</span>
        </>}
        {room.upcomingBookingId != null && <span>{t("pair.nextArrival")}: {room.nextArrival} · {i18next.t('label.booking', { ns: 'common', lng: locale })} #{room.upcomingBookingId}</span>}
        <span>{t("pair.latestTurnover")}: {turnoverLabel(room, t)}</span>
        {room.blockingWorkOrderCount > 0 && (
          <span className="attention-text">{room.blockingWorkOrderCount} {t("pair.blockingOrders")}: {room.blockingWorkOrder || t("pair.viewTasks")}</span>
        )}
      </div>
      <div className="room-board-links">
        {room.stayId != null && <Link to={`/stays/${room.stayId}`}>{t("pair.viewStay")}</Link>}
        {room.currentBookingId != null && <Link to={`/reservations/${room.currentBookingId}`}>{t("pair.viewBooking")}</Link>}
        {room.upcomingBookingId != null && <Link to={`/reservations/${room.upcomingBookingId}`}>{t("pair.viewReservation")}</Link>}
        {room.blockingWorkOrderCount > 0 && <Link to={`/work-orders?roomId=${room.roomId}`}>{t("pair.viewBlockers")}</Link>}
        {room.blockingWorkOrderId != null && <Link to={`/work-orders/${room.blockingWorkOrderId}`}>{t("pair.openBlocker")}</Link>}
        {(room.roomStatus === 3 || room.turnoverId != null || room.blockingWorkOrderCount > 0) && (
          <Link to={`/housekeeping?roomId=${room.roomId}`}>{t("pair.viewHousekeeping")}</Link>
        )}
      </div>
    </article>
  )
}

export function RoomBoardPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.front_desk.room_board_messages').t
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
          ? t("pair.noAccess")
          : displayError(cause, t("pair.loadFailed"), locale))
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
        <div><p className="kicker">{i18next.t('decor.frontDeskRooms', { ns: 'common', lng: locale })}</p><h2>{i18next.t('decor.roomBoard', { ns: 'common', lng: locale })}</h2><p>{t("pair.intro")}</p></div>
        <div className="actions">
          <Link to="/rooms/timeline">{t("pair.timeline")}</Link>
          <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t("pair.refresh")}</button>
        </div>
      </div>
      {loading && !board && <p className="notice">{t("pair.loading")}</p>}
      {loading && board && <p className="notice">{t("pair.refreshing")}</p>}
      {error && <p className="error-banner" role="alert">{error}</p>}
      {board && <>
        <p className="workflow-note">{t("pair.businessDate")} {board.time.businessDate} · {t("pair.hotelDate")} {board.time.hotelDate} · {businessDateStatusLabel(board.time.businessDateStatus, locale)} · {rooms.length} {t("pair.rooms")}</p>
        {board.time.businessDateStatus !== 'CURRENT' && (
          <p className="warning-banner" role="alert">{t("pair.timeWarning")}: {board.time.reason || businessDateStatusLabel(board.time.businessDateStatus, locale)}</p>
        )}
        <div className="room-board-filters">
          <div className="room-status-filters" aria-label={t("pair.filters")}>
            {roomStatuses.map((option) => (
              <button key={option.value} type="button" className={status === option.value ? 'selected' : ''}
                onClick={() => setParams(option.value ? { status: option.value } : {})}>
                {option.value ? roomStatusLabel(Number(option.value), locale) : t("pair.all")}
              </button>
            ))}
          </div>
          <div className="filter-bar">
            <label>{t("pair.roomSearch")}<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("pair.roomPlaceholder")} /></label>
            <label>{t("pair.roomType")}<select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">{t("pair.allTypes")}</option>
              {types.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>{t("pair.floors")}<select value={floor} onChange={(event) => setFloor(event.target.value)}>
              <option value="">{t("pair.allFloors")}</option>
              {floors.map((value) => <option key={value} value={value}>{value} {t("pair.floor")}</option>)}
            </select></label>
          </div>
        </div>
        <p className="room-board-count">{t("pair.showing")} {filtered.length} / {rooms.length} {t("pair.rooms")}</p>
        {focusedRoomId && <button type="button" onClick={() => setParams({})}>{t("pair.showAll")}</button>}
        {filtered.length === 0 ? <p className="notice">{t("pair.empty")}</p> : (
          <div className="room-board-grid">{filtered.map((room) => <RoomCard key={room.roomId} room={room} />)}</div>
        )}
      </>}
    </section>
  )
}
