import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getRoomTimeline } from '../features/front-desk/front-desk-api'
import { RoomTimelineGrid, RoomTimelineLegend } from '../features/front-desk/RoomTimelineGrid'
import { ApiError } from '../lib/api/client'
import type { RoomTimeline } from '../types/room-timeline'
import { useLocale } from '../i18n/useLocale'
import { businessDateStatusLabel } from '../i18n/business-labels'

import '../features/front-desk/room-timeline.css'

type Filters = {
  start: string
  days: number
  roomId: string
  roomNumber: string
  roomTypeId: string
  page: number
}

const initial: Filters = { start: '', days: 14, roomId: '', roomNumber: '', roomTypeId: '', page: 1 }

export function RoomTimelinePage() {
  const { locale } = useLocale()
  const t = useTranslation('features.front_desk.timeline_messages').t
  const [searchParams, setSearchParams] = useSearchParams()
  const initialRoomId = searchParams.get('roomId') || ''
  const initialRoomNumber = initialRoomId ? '' : (searchParams.get('roomNumber') || '')
  const [draft, setDraft] = useState<Filters>(() => ({ ...initial, roomId: initialRoomId, roomNumber: initialRoomNumber }))
  const [filters, setFilters] = useState<Filters>(() => ({ ...initial, roomId: initialRoomId, roomNumber: initialRoomNumber }))
  const [timeline, setTimeline] = useState<RoomTimeline | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getRoomTimeline(filters, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setTimeline(result)
      setDraft((current) => current.start ? current : { ...current, start: result.startDate })
      setError('')
      setLoading(false)
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      setError(cause instanceof ApiError && cause.status === 403
        ? t("pair.noAccess")
        : displayError(cause, t("pair.loadFailed"), locale))
      setLoading(false)
    })
    return () => controller.abort()
  }, [filters, refresh, locale, t])

  function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    if (filters.roomId) setSearchParams({})
    setFilters({ ...draft, roomId: '', page: 1 })
  }

  function clearExactRoom() {
    setLoading(true)
    setSearchParams({})
    setDraft((current) => ({ ...current, roomId: '' }))
    setFilters((current) => ({ ...current, roomId: '', page: 1 }))
  }

  function turnPage(page: number) {
    setLoading(true)
    setFilters((current) => ({ ...current, page }))
  }

  return <section className="room-timeline-page">
    <div className="page-heading">
      <div>
        <p className="kicker">{i18next.t('decor.frontDeskRooms', { ns: 'common', lng: locale })}</p>
        <h2>{t("pair.title")}</h2>
        <p>{t("pair.intro")}</p>
      </div>
      <div className="actions">
        <Link to="/rooms">{t("pair.back")}</Link>
        <button type="button" onClick={() => { setLoading(true); setRefresh((value) => value + 1) }}>{t("pair.refresh")}</button>
      </div>
    </div>

    {timeline && <>
      <p className="workflow-note">{t("pair.businessDate")} {timeline.time.businessDate} · {t("pair.hotelDate")} {timeline.time.hotelDate}
        {' · '}{t("pair.start")} {timeline.startDate} · {timeline.days} {t("pair.day")}</p>
      {timeline.time.businessDateStatus !== 'CURRENT' && <p className="warning-banner" role="alert">
        {t("pair.timeStatus")}: {businessDateStatusLabel(timeline.time.businessDateStatus, locale)}. {timeline.time.reason}
      </p>}
    </>}

    <form className="timeline-filters" onSubmit={submit}>
      <label>{t("pair.start")}<input type="date" value={draft.start}
        onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
      <label>{t("pair.days")}<select value={draft.days}
        onChange={(event) => setDraft({ ...draft, days: Number(event.target.value) })}>
        <option value={7}>7 {t("pair.day")}</option><option value={14}>14 {t("pair.day")}</option><option value={28}>28 {t("pair.day")}</option>
      </select></label>
      <label>{t("pair.roomNumber")}<input value={draft.roomNumber} maxLength={50}
        onChange={(event) => setDraft({ ...draft, roomNumber: event.target.value })}
        placeholder={t("pair.searchRoom")} /></label>
      <label>{t("pair.roomType")}<select value={draft.roomTypeId}
        onChange={(event) => setDraft({ ...draft, roomTypeId: event.target.value })}>
        <option value="">{t("pair.allTypes")}</option>
        {timeline?.roomTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
      </select></label>
      <button type="submit">{t("pair.apply")}</button>
      {filters.roomId && <button type="button" onClick={clearExactRoom}>{t("pair.showAllRooms")}</button>}
    </form>

    <RoomTimelineLegend />
    <p className="timeline-explanation">{t("pair.explanation")}</p>
    {loading && <p className="notice" role="status">{t("pair.loading")}</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {timeline && <>
      <p className="timeline-summary">{t("pair.shown")} {timeline.rooms.length} / {timeline.totalRooms} {t("pair.rooms")}.
        {timeline.unassignedBookings > 0 && <> {timeline.unassignedBookings} {t("pair.unassigned")}, <Link to="/reservations">{t("pair.seeReservations")}</Link>.</>}
      </p>
      <RoomTimelineGrid timeline={timeline} />
      <div className="pager">
        <button type="button" disabled={filters.page <= 1 || loading}
          onClick={() => turnPage(filters.page - 1)}>{t("pair.previous")}</button>
        <span>{t("pair.page")} {timeline.page} · {t("pair.perPage")} {timeline.pageSize}</span>
        <button type="button" disabled={loading || filters.page * timeline.pageSize >= timeline.totalRooms}
          onClick={() => turnPage(filters.page + 1)}>{t("pair.next")}</button>
      </div>
    </>}
  </section>
}
