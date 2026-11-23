import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../lib/api/client'
import { getRoomBoard } from '../features/front-desk/front-desk-api'
import type { RoomBoard, RoomBoardItem } from '../types/front-desk'

const statuses = [
  { value: '', label: '全部' },
  { value: '1', label: 'AVAILABLE' },
  { value: '2', label: 'BOOKED' },
  { value: '4', label: 'OCCUPIED' },
  { value: '3', label: 'MAINTENANCE' },
  { value: '0', label: 'DISABLED' },
] as const

function statusLabel(value: number) {
  return statuses.find((status) => status.value === String(value))?.label || `未知状态 ${value}`
}

function turnoverLabel(room: RoomBoardItem) {
  if (room.turnoverId == null) return '无当前周转任务'
  if (room.turnoverStatus === 0) return '待认领'
  if (room.turnoverStatus === 1) return '清洁中'
  if (room.turnoverStatus === 2 && room.inspectionStatus === 1) return '清洁及检查完成'
  if (room.turnoverStatus === 2) return '等待检查'
  if (room.turnoverStatus === 3) return '任务已取消'
  return '周转状态待核对'
}

function RoomCard({ room }: { room: RoomBoardItem }) {
  return (
    <article className="room-board-card">
      <div className="room-board-heading">
        <div><small>{room.roomTypeName} · {room.floor} 层</small><h3>{room.roomNumber}</h3></div>
        <span className={`room-status room-${room.roomStatus}`}>{statusLabel(room.roomStatus)}</span>
      </div>
      <div className="room-board-facts">
        {room.roomStatus === 4 && room.stayId != null && <>
          <span>在住：{room.primaryGuest || '住客待核对'}</span>
          <span>Stay #{room.stayId} · 有效离店 {room.plannedCheckout || '待核对'}</span>
        </>}
        {room.upcomingBookingId != null && <span>下次到店：{room.nextArrival} · Booking #{room.upcomingBookingId}</span>}
        <span>最近周转：{turnoverLabel(room)}</span>
        {room.blockingWorkOrderCount > 0 && (
          <span className="attention-text">{room.blockingWorkOrderCount} 个放房阻断工单：{room.blockingWorkOrder || '查看房务任务'}</span>
        )}
      </div>
      <div className="room-board-links">
        {room.stayId != null && <Link to={`/stays/${room.stayId}`}>查看 Stay</Link>}
        {room.currentBookingId != null && <Link to={`/reservations/${room.currentBookingId}`}>查看 Booking</Link>}
        {room.upcomingBookingId != null && <Link to={`/reservations/${room.upcomingBookingId}`}>查看预订</Link>}
        {room.blockingWorkOrderCount > 0 && <Link to={`/work-orders?roomId=${room.roomId}`}>查看阻断工单</Link>}
        {room.blockingWorkOrderId != null && <Link to={`/work-orders/${room.blockingWorkOrderId}`}>打开最新阻断工单</Link>}
        {(room.roomStatus === 3 || room.turnoverId != null || room.blockingWorkOrderCount > 0) && (
          <Link to={`/housekeeping?roomId=${room.roomId}`}>查看客房清洁</Link>
        )}
      </div>
    </article>
  )
}

export function RoomBoardPage() {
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
          ? '当前账号没有 Room Board 读取权限。'
          : cause instanceof Error ? cause.message : '房态读取失败')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload])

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
        <div><p className="kicker">FRONT DESK · ROOMS</p><h2>Room Board</h2><p>房态来自酒店后端；状态变更仍通过正式业务流程。</p></div>
        <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button>
      </div>
      {loading && !board && <p className="notice">正在读取房态…</p>}
      {loading && board && <p className="notice">正在刷新，当前显示上次读取的房态…</p>}
      {error && <p className="error-banner" role="alert">{error}</p>}
      {board && <>
        <p className="workflow-note">营业日 {board.time.businessDate} · 酒店日期 {board.time.hotelDate} · {board.time.businessDateStatus} · 共 {rooms.length} 间</p>
        {board.time.businessDateStatus !== 'CURRENT' && (
          <p className="warning-banner" role="alert">酒店时间状态需要处理：{board.time.reason || board.time.businessDateStatus}</p>
        )}
        <div className="room-board-filters">
          <div className="room-status-filters" aria-label="房态筛选">
            {statuses.map((option) => (
              <button key={option.value} type="button" className={status === option.value ? 'selected' : ''}
                onClick={() => setParams(option.value ? { status: option.value } : {})}>
                {option.label}
              </button>
            ))}
          </div>
          <div className="filter-bar">
            <label>房号搜索<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="输入房号" /></label>
            <label>房型<select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">全部房型</option>
              {types.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>楼层<select value={floor} onChange={(event) => setFloor(event.target.value)}>
              <option value="">全部楼层</option>
              {floors.map((value) => <option key={value} value={value}>{value} 层</option>)}
            </select></label>
          </div>
        </div>
        <p className="room-board-count">显示 {filtered.length} / {rooms.length} 间</p>
        {focusedRoomId && <button type="button" onClick={() => setParams({})}>显示全部房间</button>}
        {filtered.length === 0 ? <p className="notice">没有符合筛选条件的房间。</p> : (
          <div className="room-board-grid">{filtered.map((room) => <RoomCard key={room.roomId} room={room} />)}</div>
        )}
      </>}
    </section>
  )
}
