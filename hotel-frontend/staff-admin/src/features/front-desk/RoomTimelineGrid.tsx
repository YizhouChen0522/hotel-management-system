import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { roomStatusLabel } from './room-status'
import { timelineEventLabel } from '../../i18n/business-labels'
import type { Locale } from '../../i18n/locale'
import type { RoomTimeline, TimelineEvent } from '../../types/room-timeline'

import { useLocale } from '../../i18n/useLocale'

const legend = ['STAY', 'BOOKING', 'WORK_ORDER', 'UNAVAILABLE'] as const

function EventChip({ event, roomStatus, locale }: { event: TimelineEvent; roomStatus: number; locale: Locale }) {
  const className = `timeline-event timeline-${event.type.toLowerCase()}`
  const text = timelineEventLabel(event, roomStatus, locale)
  if (event.stayId != null) {
    return <Link className={className} to={`/stays/${event.stayId}`}>{text}</Link>
  }
  if (event.bookingId != null) {
    return <Link className={className} to={`/reservations/${event.bookingId}`}>{text}</Link>
  }
  if (event.workOrderId != null) {
    return <Link className={className} to={`/work-orders/${event.workOrderId}`}>{text}</Link>
  }
  return <span className={className}>{text}</span>
}

export function RoomTimelineLegend() {
  const t = useTranslation('features.front_desk.timeline_messages').t
  return <div className="timeline-legend" aria-label={t("pair.legend")}>
    {legend.map((type) => <span key={type}>
      <i className={`timeline-swatch timeline-${type.toLowerCase()}`} aria-hidden="true" />
      {t(`pair.${type === 'STAY' ? 'stay' : type === 'BOOKING' ? 'booking' : type === 'WORK_ORDER' ? 'workOrder' : 'unavailable'}`)}
    </span>)}
  </div>
}

export function RoomTimelineGrid({ timeline }: { timeline: RoomTimeline }) {
  const { locale } = useLocale()
  const t = useTranslation('features.front_desk.timeline_messages').t
  if (timeline.rooms.length === 0) {
    return <p className="notice">{t("pair.noRooms")}</p>
  }
  const dates = timeline.rooms[0].dates.map((day) => day.date)
  return <div className="timeline-scroll" role="region" aria-label={t("pair.title")} tabIndex={0}>
    <div className="timeline-grid" style={{ '--timeline-days': timeline.days } as React.CSSProperties}>
      <div className="timeline-room-head">{t("pair.room")}</div>
      {dates.map((date) => <div className="timeline-date-head" key={date}>
        <strong>{date.slice(5)}</strong><small>{date.slice(0, 4)}</small>
      </div>)}
      {timeline.rooms.map((room) => <div className="timeline-row" key={room.roomId}>
        <div className="timeline-room-label">
          <Link to={`/rooms?roomId=${room.roomId}`}>{room.roomNumber}</Link>
          <small>{room.roomTypeName} · {room.floor} {t("pair.floor")}</small>
          <small>{t("pair.current")}: {roomStatusLabel(room.roomStatus, locale)}</small>
        </div>
        {room.dates.map((day) => <div className="timeline-day" key={day.date}
          aria-label={`${room.roomNumber} ${day.date}`}>
          {day.events.length === 0 ? <span className="timeline-no-record">{t("pair.noRecord")}</span>
            : day.events.map((event, index) => <EventChip key={`${event.type}-${event.bookingId}-${event.stayId}-${event.workOrderId}-${index}`} event={event} roomStatus={room.roomStatus} locale={locale} />)}
        </div>)}
      </div>)}
    </div>
  </div>
}
