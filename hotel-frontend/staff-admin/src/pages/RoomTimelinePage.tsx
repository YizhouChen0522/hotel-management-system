import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getRoomTimeline } from '../features/front-desk/front-desk-api'
import { RoomTimelineGrid, RoomTimelineLegend } from '../features/front-desk/RoomTimelineGrid'
import { ApiError } from '../lib/api/client'
import type { RoomTimeline } from '../types/room-timeline'
import '../features/front-desk/room-timeline.css'

type Filters = {
  start: string
  days: number
  roomNumber: string
  roomTypeId: string
  page: number
}

const initial: Filters = { start: '', days: 14, roomNumber: '', roomTypeId: '', page: 1 }

export function RoomTimelinePage() {
  const [draft, setDraft] = useState(initial)
  const [filters, setFilters] = useState(initial)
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
        ? '当前账号没有房间时间轴读取权限。'
        : cause instanceof Error ? cause.message : '房间时间轴读取失败')
      setLoading(false)
    })
    return () => controller.abort()
  }, [filters, refresh])

  function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setFilters({ ...draft, page: 1 })
  }

  function turnPage(page: number) {
    setLoading(true)
    setFilters((current) => ({ ...current, page }))
  }

  return <section className="room-timeline-page">
    <div className="page-heading">
      <div>
        <p className="kicker">FRONT DESK · ROOMS</p>
        <h2>房间时间轴</h2>
        <p>查看已分房预订、实际入住和当前维修阻断。此页面仅供查看。</p>
      </div>
      <div className="actions">
        <Link to="/rooms">返回 Room Board</Link>
        <button type="button" onClick={() => { setLoading(true); setRefresh((value) => value + 1) }}>刷新</button>
      </div>
    </div>

    {timeline && <>
      <p className="workflow-note">营业日 {timeline.time.businessDate} · 酒店日期 {timeline.time.hotelDate}
        {' · '}当前范围从 {timeline.startDate} 起共 {timeline.days} 天</p>
      {timeline.time.businessDateStatus !== 'CURRENT' && <p className="warning-banner" role="alert">
        酒店时间状态：{timeline.time.businessDateStatus}。{timeline.time.reason}
      </p>}
    </>}

    <form className="timeline-filters" onSubmit={submit}>
      <label>起始日期<input type="date" value={draft.start}
        onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
      <label>展示天数<select value={draft.days}
        onChange={(event) => setDraft({ ...draft, days: Number(event.target.value) })}>
        <option value={7}>7 天</option><option value={14}>14 天</option><option value={28}>28 天</option>
      </select></label>
      <label>房号<input value={draft.roomNumber} maxLength={50}
        onChange={(event) => setDraft({ ...draft, roomNumber: event.target.value })}
        placeholder="搜索房号" /></label>
      <label>房型<select value={draft.roomTypeId}
        onChange={(event) => setDraft({ ...draft, roomTypeId: event.target.value })}>
        <option value="">全部房型</option>
        {timeline?.roomTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
      </select></label>
      <button type="submit">应用筛选</button>
    </form>

    <RoomTimelineLegend />
    <p className="timeline-explanation">空白仅表示本时间轴没有分房或入住记录，并不代表房间可以出售。
      “当前停用 / 维修”与开放工单的结束时间未知，不能当作未来维修排期。</p>
    {loading && <p className="notice" role="status">正在读取时间轴…</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {timeline && <>
      <p className="timeline-summary">显示 {timeline.rooms.length} / {timeline.totalRooms} 间房。
        {timeline.unassignedBookings > 0 && <>本日期范围有 {timeline.unassignedBookings} 个已确认但未分房的预订，
          <Link to="/reservations">请在预订管理查看</Link>。</>}
      </p>
      <RoomTimelineGrid timeline={timeline} />
      <div className="pager">
        <button type="button" disabled={filters.page <= 1 || loading}
          onClick={() => turnPage(filters.page - 1)}>上一页房间</button>
        <span>第 {timeline.page} 页 · 每页 {timeline.pageSize} 间</span>
        <button type="button" disabled={loading || filters.page * timeline.pageSize >= timeline.totalRooms}
          onClick={() => turnPage(filters.page + 1)}>下一页房间</button>
      </div>
    </>}
  </section>
}
