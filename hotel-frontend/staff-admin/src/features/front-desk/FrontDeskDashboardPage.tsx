import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../lib/api/client'
import { getFrontDeskDashboard } from './front-desk-api'
import { dateTime, money, reservationStatus } from '../reservation/format'
import type {
  DashboardReservation,
  DashboardStay,
  FrontDeskDashboard,
  RoomBoardItem,
} from '../../types/front-desk'

function amount(value: number | null) {
  return value == null || !Number.isFinite(value) ? '—' : money(value)
}

function depositStatus(value: string) {
  return ({
    RECEIVED: '订金已收',
    TRANSFERRED: '已转入住账务',
    PENDING_REFUND: '退款待处理',
    NOT_RECEIVED: '未收订金',
  } as Record<string, string>)[value] || value
}

function ReservationRow({ reservation, arrival = false }: {
  reservation: DashboardReservation
  arrival?: boolean
}) {
  return (
    <Link className="work-row" to={`/reservations/${reservation.bookingId}`}>
      <div className="work-row-main">
        <strong>#{reservation.bookingId} · {reservation.bookerName || '未登记订房人'}</strong>
        <span>{reservation.roomTypeName} · {reservation.checkInDate} → {reservation.checkOutDate}</span>
      </div>
      <div className="work-row-meta">
        <span>{reservation.guestCount} 位住客 · {amount(reservation.contractPrice)}</span>
        {arrival ? <span>房间 {reservation.reservedRoomNumber || '待分配'} · 登记 {reservation.registeredGuestCount}/{reservation.guestCount}</span>
          : <span>创建 {dateTime(reservation.createdTime)}</span>}
        {arrival && <span>{depositStatus(reservation.depositStatus)} · {reservation.primaryIdentityComplete ? '主要住客资料完整' : '主要住客待登记'}</span>}
      </div>
      <span className={`status-badge status-${reservation.status}`}>{reservationStatus(reservation.status)}</span>
    </Link>
  )
}

function StayRow({ stay }: { stay: DashboardStay }) {
  const attention = stay.checkoutAttention.startsWith('Unconfirmed overdue occupancy')
    ? '未确认逾期占房：请联系住客，正式确认单晚延住或办理合法退房；系统不会自动补费。'
    : stay.checkoutAttention
  return (
    <Link className="work-row" to={`/stays/${stay.stayId}`}>
      <div className="work-row-main">
        <strong>Stay #{stay.stayId} · {stay.primaryGuest || '住客待核对'}</strong>
        <span>Booking #{stay.bookingId} · 房间 {stay.roomNumber || '待核对'} · 有效离店 {stay.plannedCheckout}</span>
      </div>
      <div className="work-row-meta">
        <span>Folio 余额 {amount(stay.folioBalance)}</span>
        <span className={stay.checkoutAttention.includes('Open Stay') ? '' : 'attention-text'}>{attention}</span>
      </div>
    </Link>
  )
}

function AttentionRow({ room }: { room: RoomBoardItem }) {
  const details = [
    room.roomStatus === 3 ? 'MAINTENANCE' : null,
    room.turnoverId != null && room.turnoverStatus != null && room.turnoverStatus < 2 ? `Turnover #${room.turnoverId} 待处理` : null,
    room.turnoverId != null && room.inspectionStatus !== 1 ? '清洁/检查待完成' : null,
    room.blockingWorkOrderCount > 0 ? `${room.blockingWorkOrderCount} 个放房阻断 WorkOrder` : null,
  ].filter(Boolean)
  return (
    <div className="work-row">
      <div className="work-row-main">
        <strong>房间 {room.roomNumber} · {room.roomTypeName}</strong>
        <span>{details.join(' · ') || '查看客房任务'}</span>
        {room.blockingWorkOrder && <span className="attention-text">{room.blockingWorkOrder}</span>}
        <span className="room-board-links">
          {room.blockingWorkOrderCount > 0 && <Link to={`/work-orders?roomId=${room.roomId}`}>查看维修工单</Link>}
          {room.blockingWorkOrderId != null && <Link to={`/work-orders/${room.blockingWorkOrderId}`}>最新阻断工单</Link>}
          <Link to={`/housekeeping?roomId=${room.roomId}`}>查看客房清洁</Link>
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
          ? '当前账号没有前台工作台读取权限。'
          : cause instanceof Error ? cause.message : '工作台读取失败')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload])

  const summary = dashboard?.summary
  const metrics = summary ? [
    ['待处理预订', summary.pendingReservations, '#pending'],
    ['今日到店', summary.todayArrivals, '#arrivals'],
    ['今日离店', summary.todayDepartures, '#departures'],
    ['在住宾客', summary.inHouseGuests, '#in-house'],
    ['待清洁客房', summary.housekeepingRooms, '#attention'],
    ['维护/工单阻断客房', summary.blockedRooms, '/rooms?status=3'],
    ['未结 Folio', summary.outstandingFolios, '#financial-attention'],
    ['逾期未确认占房', summary.overdueStays, '#overdue'],
  ] as const : []

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">FRONT DESK · TODAY</p>
          <h2>今日前台工作台</h2>
          <p>按酒店营业日组织待处理的预订、离店与客房任务。</p>
        </div>
        <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button>
      </div>

      {loading && !dashboard && <p className="notice">正在读取今日工作台…</p>}
      {loading && dashboard && <p className="notice">正在刷新，当前显示上次读取的工作台数据…</p>}
      {error && <p className="error-banner" role="alert">{error}</p>}
      {dashboard && <>
        <p className="workflow-note">营业日 {dashboard.time.businessDate} · 酒店日期 {dashboard.time.hotelDate} · {dashboard.time.businessDateStatus}</p>
        {dashboard.time.businessDateStatus !== 'CURRENT' && (
          <p className="warning-banner" role="alert">酒店时间状态需要处理：{dashboard.time.reason || dashboard.time.businessDateStatus}</p>
        )}
        <div className="today-summary">
          {metrics.map(([label, value, target]) => (
            <Link key={label} className="summary-card" to={target}>
              <span>{label}</span><strong>{value}</strong>
            </Link>
          ))}
        </div>
        <WorkSection id="pending" title="待处理预订" count={summary?.pendingReservations ?? 0} empty="当前没有待审批预订。">
          {dashboard.pendingReservations.map((item) => <ReservationRow key={item.bookingId} reservation={item} />)}
          {(summary?.pendingReservations ?? 0) > dashboard.pendingReservations.length && <Link to="/reservations">查看全部预订 →</Link>}
        </WorkSection>
        <WorkSection id="arrivals" title="今日到店" count={summary?.todayArrivals ?? 0} empty="今天没有尚未入住的预订。">
          {dashboard.arrivals.map((item) => <ReservationRow key={item.bookingId} reservation={item} arrival />)}
        </WorkSection>
        <WorkSection id="overdue" title="逾期未确认占房" count={summary?.overdueStays ?? 0} empty="当前没有逾期未确认的在住记录。">
          {(summary?.overdueStays ?? 0) > 0 && <p className="workflow-note">请联系住客确认下一步。夜审不会替住客延住或自动补记房费；房间仍保持实际占用。</p>}
          {dashboard.overdueStays.map((item) => <StayRow key={item.stayId} stay={item} />)}
          {(summary?.overdueStays ?? 0) > dashboard.overdueStays.length && <Link to="/stays">查看全部在住记录 →</Link>}
        </WorkSection>
        <div className="today-columns">
          <WorkSection id="departures" title="今日离店" count={summary?.todayDepartures ?? 0} empty="今天没有计划离店的在住记录。">
            {dashboard.departures.map((item) => <StayRow key={item.stayId} stay={item} />)}
          </WorkSection>
          <WorkSection id="in-house" title="当前在住" count={dashboard.inHouse.length} empty="当前没有在住记录。">
            {dashboard.inHouse.map((item) => <StayRow key={item.stayId} stay={item} />)}
            <Link to="/stays">查看全部住宿 →</Link>
          </WorkSection>
        </div>
        <WorkSection id="attention" title="运营关注" count={dashboard.operationalAttention.length} empty="当前没有需要关注的客房阻断。">
          {dashboard.operationalAttention.map((item) => <AttentionRow key={item.roomId} room={item} />)}
          <Link to="/rooms">打开 Room Board →</Link>
          <Link to="/tasks?scope=team&status=0">团队待处理任务 →</Link>
          <Link to="/tasks?scope=team&status=4">受阻任务 →</Link>
          <Link to="/tasks">分配给我的任务 →</Link>
        </WorkSection>
        <WorkSection id="financial-attention" title="账务关注" count={summary?.outstandingFolios ?? 0} empty="当前没有未结余额或待处理退款。">
          {dashboard.financialAttention.map((item) => <StayRow key={item.stayId} stay={item} />)}
          {(summary?.outstandingFolios ?? 0) > dashboard.financialAttention.length && <Link to="/stays">查看全部住宿 →</Link>}
        </WorkSection>
      </>}
    </section>
  )
}
