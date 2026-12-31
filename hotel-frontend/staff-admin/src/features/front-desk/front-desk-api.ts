import { apiFetch } from '../../lib/api/client'
import type { FrontDeskDashboard, RoomBoard } from '../../types/front-desk'
import type { RoomTimeline } from '../../types/room-timeline'

export const getFrontDeskDashboard = (signal: AbortSignal) =>
  apiFetch<FrontDeskDashboard>('/api/staff/dashboard/front-desk', { signal })

export const getRoomBoard = (signal: AbortSignal) =>
  apiFetch<RoomBoard>('/api/staff/rooms/board', { signal })

export function getRoomTimeline(options: {
  start?: string
  days: number
  roomId?: string
  roomNumber?: string
  roomTypeId?: string
  page: number
}, signal: AbortSignal) {
  const params = new URLSearchParams({ days: String(options.days), page: String(options.page) })
  if (options.start) params.set('start', options.start)
  if (options.roomId) params.set('roomId', options.roomId)
  if (options.roomNumber) params.set('roomNumber', options.roomNumber)
  if (options.roomTypeId) params.set('roomTypeId', options.roomTypeId)
  return apiFetch<RoomTimeline>(`/api/staff/rooms/timeline?${params}`, { signal })
}
