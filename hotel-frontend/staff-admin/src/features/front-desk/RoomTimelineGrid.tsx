import { Link } from 'react-router-dom'
import { roomStatusLabel } from './room-status'
import type { RoomTimeline, TimelineEvent } from '../../types/room-timeline'

const legend = [
  { type: 'STAY', label: '实际入住' },
  { type: 'BOOKING', label: '已确认预订' },
  { type: 'WORK_ORDER', label: '当前阻断工单' },
  { type: 'UNAVAILABLE', label: '当前停用 / 维修' },
] as const

function EventChip({ event }: { event: TimelineEvent }) {
  const className = `timeline-event timeline-${event.type.toLowerCase()}`
  if (event.stayId != null) {
    return <Link className={className} to={`/stays/${event.stayId}`}>{event.label}</Link>
  }
  if (event.bookingId != null) {
    return <Link className={className} to={`/reservations/${event.bookingId}`}>{event.label}</Link>
  }
  if (event.workOrderId != null) {
    return <Link className={className} to={`/work-orders/${event.workOrderId}`}>{event.label}</Link>
  }
  return <span className={className}>{event.label}</span>
}

export function RoomTimelineLegend() {
  return <div className="timeline-legend" aria-label="时间轴图例">
    {legend.map((item) => <span key={item.type}>
      <i className={`timeline-swatch timeline-${item.type.toLowerCase()}`} aria-hidden="true" />
      {item.label}
    </span>)}
  </div>
}

export function RoomTimelineGrid({ timeline }: { timeline: RoomTimeline }) {
  if (timeline.rooms.length === 0) {
    return <p className="notice">当前筛选范围没有房间。可更换房号、房型或页码。</p>
  }
  const dates = timeline.rooms[0].dates.map((day) => day.date)
  return <div className="timeline-scroll" role="region" aria-label="房间时间轴" tabIndex={0}>
    <div className="timeline-grid" style={{ '--timeline-days': timeline.days } as React.CSSProperties}>
      <div className="timeline-room-head">房间</div>
      {dates.map((date) => <div className="timeline-date-head" key={date}>
        <strong>{date.slice(5)}</strong><small>{date.slice(0, 4)}</small>
      </div>)}
      {timeline.rooms.map((room) => <div className="timeline-row" key={room.roomId}>
        <div className="timeline-room-label">
          <Link to={`/rooms?roomId=${room.roomId}`}>{room.roomNumber}</Link>
          <small>{room.roomTypeName} · {room.floor} 层</small>
          <small>当前：{roomStatusLabel(room.roomStatus)}</small>
        </div>
        {room.dates.map((day) => <div className="timeline-day" key={day.date}
          aria-label={`${room.roomNumber} ${day.date}`}>
          {day.events.length === 0 ? <span className="timeline-no-record">无记录</span>
            : day.events.map((event, index) => <EventChip key={`${event.type}-${event.bookingId}-${event.stayId}-${event.workOrderId}-${index}`} event={event} />)}
        </div>)}
      </div>)}
    </div>
  </div>
}
