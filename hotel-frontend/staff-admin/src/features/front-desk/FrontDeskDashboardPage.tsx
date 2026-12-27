import { useTranslation } from 'react-i18next'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../lib/api/client'
import { getFrontDeskDashboard } from './front-desk-api'
import { formatHotelDateTime, formatMoney } from '../../i18n/format'
import { useLocale } from '../../i18n/useLocale'
import { businessDateStatusLabel, checkoutAttentionLabel, timeContextReasonLabel } from '../../i18n/business-labels'
import { displayError } from '../../i18n/error-display'
import { reservationStatus } from '../reservation/format'
import { roomStatusLabel } from './room-status'
import type { Locale } from '../../i18n/locale'

import type {
  DashboardReservation,
  DashboardStay,
  FrontDeskDashboard,
  RoomBoardItem,
} from '../../types/front-desk'

function amount(value: number | null, locale: Locale) {
  return value == null || !Number.isFinite(value) ? '—' : formatMoney(value, 'CNY', locale)
}

function depositStatus(value: string, dt: (key: string) => string) {
  return ({
    RECEIVED: dt("copy.deposit.received"),
    TRANSFERRED: dt("copy.transferred.to.stay"),
    PENDING_REFUND: dt("copy.refund.pending"),
    NOT_RECEIVED: dt("copy.deposit.not.received"),
  } as Record<string, string>)[value] || value
}

function ReservationRow({ reservation, arrival = false }: {
  reservation: DashboardReservation
  arrival?: boolean
}) {
  const dt = useTranslation('features.front_desk.dashboard_messages').t
  const { locale } = useLocale()
  return (
    <Link className="work-row" to={`/reservations/${reservation.bookingId}`}>
      <div className="work-row-main">
        <strong>#{reservation.bookingId} · {reservation.bookerName || dt("copy.booker.not.registered")}</strong>
        <span>{reservation.roomTypeName} · {reservation.checkInDate} → {reservation.checkOutDate}</span>
      </div>
      <div className="work-row-meta">
        <span>{reservation.guestCount} {dt("copy.guests")} · {amount(reservation.contractPrice, locale)}</span>
        {arrival ? <span>{dt("copy.room")} {reservation.reservedRoomNumber || dt("copy.unassigned")} · {dt("copy.registered")} {reservation.registeredGuestCount}/{reservation.guestCount}</span>
          : <span>{dt("copy.created")} {formatHotelDateTime(reservation.createdTime, locale)}</span>}
        {arrival && <span>{depositStatus(reservation.depositStatus, dt)} · {reservation.primaryIdentityComplete ? dt("copy.primary.guest.details.complete") : dt("copy.primary.guest.registration.needed")}</span>}
      </div>
      <span className={`status-badge status-${reservation.status}`}>{reservationStatus(reservation.status, locale)}</span>
    </Link>
  )
}

function StayRow({ stay }: { stay: DashboardStay }) {
  const dt = useTranslation('features.front_desk.dashboard_messages').t
  const common = useTranslation('common').t
  const { locale } = useLocale()
  const attention = checkoutAttentionLabel(stay.checkoutAttentionCode, stay.checkoutAttention, locale)
  return (
    <Link className="work-row" to={`/stays/${stay.stayId}`}>
      <div className="work-row-main">
        <strong>{common('label.stay')} #{stay.stayId} · {stay.primaryGuest || dt("copy.guest.to.verify")}</strong>
        <span>{common('label.booking')} #{stay.bookingId} · {dt("copy.room")} {stay.roomNumber || dt("copy.to.verify")} · {dt("copy.effective.checkout")} {stay.plannedCheckout}</span>
      </div>
      <div className="work-row-meta">
        <span>{common('label.folio')} {dt("copy.balance")} {amount(stay.folioBalance, locale)}</span>
        <span className={stay.checkoutAttentionCode === 'READY_FOR_CHECKOUT_VALIDATION' || stay.checkoutAttention.includes('Open Stay') ? '' : 'attention-text'}>{attention}</span>
      </div>
    </Link>
  )
}

function AttentionRow({ room }: { room: RoomBoardItem }) {
  const dt = useTranslation('features.front_desk.dashboard_messages').t
  const common = useTranslation('common').t
  const { locale } = useLocale()
  const details = [
    room.roomStatus === 3 ? roomStatusLabel(room.roomStatus, locale) : null,
    room.turnoverId != null && room.turnoverStatus != null && room.turnoverStatus < 2 ? `${common('label.turnover')} #${room.turnoverId} ${dt("copy.pending")}` : null,
    room.turnoverId != null && room.inspectionStatus !== 1 ? dt("copy.cleaning.or.inspection.pending") : null,
    room.blockingWorkOrderCount > 0 ? `${room.blockingWorkOrderCount} ${dt("copy.blocking.work.orders")}` : null,
  ].filter(Boolean)
  return (
    <div className="work-row">
      <div className="work-row-main">
        <strong>{dt("copy.room")} {room.roomNumber} · {room.roomTypeName}</strong>
        <span>{details.join(' · ') || dt("copy.view.room.tasks")}</span>
        {room.blockingWorkOrder && <span className="attention-text">{room.blockingWorkOrder}</span>}
        <span className="room-board-links">
          {room.blockingWorkOrderCount > 0 && <Link to={`/work-orders?roomId=${room.roomId}`}>{dt("copy.view.work.orders")}</Link>}
          {room.blockingWorkOrderId != null && <Link to={`/work-orders/${room.blockingWorkOrderId}`}>{dt("copy.latest.blocking.work.order")}</Link>}
          <Link to={`/housekeeping?roomId=${room.roomId}`}>{dt("copy.view.housekeeping")}</Link>
        </span>
      </div>
    </div>
  )
}

function WorkSection({ id, title, count, children, empty }: {
  id: string
  title: string
  count: number
  children: ReactNode
  empty: string
}) {
  return (
    <section className="panel work-section" id={id}>
      <div className="panel-heading"><h3>{title}</h3><strong>{count}</strong></div>
      {count === 0 ? <p className="empty-state">{empty}</p> : <div className="work-list">{children}</div>}
    </section>
  )
}

export function FrontDeskDashboardPage() {
  const dt = useTranslation('features.front_desk.dashboard_messages').t
  const common = useTranslation('common').t
  const { locale } = useLocale()
  const [dashboard, setDashboard] = useState<FrontDeskDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getFrontDeskDashboard(controller.signal)
      .then((value) => { setDashboard(value); setError('') })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setDashboard(null)
        setError(cause instanceof ApiError && cause.status === 403
          ? dt("copy.you.do.not.have.permission.to.view.the.front.desk.dashboard")
          : displayError(cause, dt("copy.could.not.load.the.dashboard"), locale))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload, dt, locale])

  const summary = dashboard?.summary
  const metrics = summary ? [
    [dt("copy.pending.reservations"), summary.pendingReservations, '#pending'],
    [dt("copy.arrivals.today"), summary.todayArrivals, '#arrivals'],
    [dt("copy.departures.today"), summary.todayDepartures, '#departures'],
    [dt("copy.in.house.guests"), summary.inHouseGuests, '#in-house'],
    [dt("copy.rooms.needing.housekeeping"), summary.housekeepingRooms, '#attention'],
    [dt("copy.rooms.blocked.by.maintenance.or.work.orders"), summary.blockedRooms, '/rooms?status=3'],
    [dt("copy.outstanding.folios"), summary.outstandingFolios, '#financial-attention'],
    [dt("copy.unconfirmed.overdue.stays"), summary.overdueStays, '#overdue'],
  ] as const : []

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">{common('decor.frontDeskToday')}</p>
          <h2>{dt("copy.front.desk.today")}</h2>
          <p>{dt("copy.reservations.departures.and.room.tasks.for.the.hotel.business.date")}</p>
        </div>
        <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{dt("copy.refresh")}</button>
      </div>

      {loading && !dashboard && <p className="notice">{dt("copy.loading.today.s.dashboard")}</p>}
      {loading && dashboard && <p className="notice">{dt("copy.refreshing.showing.the.previous.snapshot")}</p>}
      {error && <p className="error-banner" role="alert">{error}</p>}
      {dashboard && <>
        <p className="workflow-note">{dt("copy.business.date")} {dashboard.time.businessDate} · {dt("copy.hotel.date")} {dashboard.time.hotelDate} · {businessDateStatusLabel(dashboard.time.businessDateStatus, locale)}</p>
        {dashboard.time.businessDateStatus !== 'CURRENT' && (
          <p className="warning-banner" role="alert">{dt("copy.hotel.time.status.needs.attention")}{timeContextReasonLabel(dashboard.time.reasonCode, dashboard.time.reasonParams, dashboard.time.reason, locale) || businessDateStatusLabel(dashboard.time.businessDateStatus, locale)}</p>
        )}
        <div className="today-summary">
          {metrics.map(([label, value, target]) => (
            <Link key={label} className="summary-card" to={target}>
              <span>{label}</span><strong>{value}</strong>
            </Link>
          ))}
        </div>
        <WorkSection id="pending" title={dt("copy.pending.reservations")} count={summary?.pendingReservations ?? 0} empty={dt("copy.no.reservations.awaiting.approval")}>
          {dashboard.pendingReservations.map((item) => <ReservationRow key={item.bookingId} reservation={item} />)}
          {(summary?.pendingReservations ?? 0) > dashboard.pendingReservations.length && <Link to="/reservations">{dt("copy.view.all.reservations")}</Link>}
        </WorkSection>
        <WorkSection id="arrivals" title={dt("copy.arrivals.today")} count={summary?.todayArrivals ?? 0} empty={dt("copy.no.arrivals.awaiting.check.in.today")}>
          {dashboard.arrivals.map((item) => <ReservationRow key={item.bookingId} reservation={item} arrival />)}
        </WorkSection>
        <WorkSection id="overdue" title={dt("copy.unconfirmed.overdue.stays")} count={summary?.overdueStays ?? 0} empty={dt("copy.no.unconfirmed.overdue.stays")}>
          {(summary?.overdueStays ?? 0) > 0 && <p className="workflow-note">{dt("copy.overdueOccupancyNightAuditNote")}</p>}
          {dashboard.overdueStays.map((item) => <StayRow key={item.stayId} stay={item} />)}
          {(summary?.overdueStays ?? 0) > dashboard.overdueStays.length && <Link to="/stays">{dt("copy.view.all.in.house.stays")}</Link>}
        </WorkSection>
        <div className="today-columns">
          <WorkSection id="departures" title={dt("copy.departures.today")} count={summary?.todayDepartures ?? 0} empty={dt("copy.no.planned.departures.today")}>
            {dashboard.departures.map((item) => <StayRow key={item.stayId} stay={item} />)}
          </WorkSection>
          <WorkSection id="in-house" title={dt("copy.currently.in.house")} count={dashboard.inHouse.length} empty={dt("copy.no.stays.currently.in.house")}>
            {dashboard.inHouse.map((item) => <StayRow key={item.stayId} stay={item} />)}
            <Link to="/stays">{dt("copy.view.all.stays")}</Link>
          </WorkSection>
        </div>
        <WorkSection id="attention" title={dt("copy.operational.attention")} count={dashboard.operationalAttention.length} empty={dt("copy.no.room.blockers.need.attention")}>
          {dashboard.operationalAttention.map((item) => <AttentionRow key={item.roomId} room={item} />)}
          <Link to="/rooms">{dt("copy.open.room.board")}</Link>
          <Link to="/tasks?scope=team&status=0">{dt("copy.team.pending.tasks")}</Link>
          <Link to="/tasks?scope=team&status=4">{dt("copy.blocked.tasks")}</Link>
          <Link to="/tasks">{dt("copy.tasks.assigned.to.me")}</Link>
        </WorkSection>
        <WorkSection id="financial-attention" title={dt("copy.financial.attention")} count={summary?.outstandingFolios ?? 0} empty={dt("copy.no.outstanding.balances.or.pending.refunds")}>
          {dashboard.financialAttention.map((item) => <StayRow key={item.stayId} stay={item} />)}
          {(summary?.outstandingFolios ?? 0) > dashboard.financialAttention.length && <Link to="/stays">{dt("copy.view.all.stays")}</Link>}
        </WorkSection>
      </>}
    </section>
  )
}
