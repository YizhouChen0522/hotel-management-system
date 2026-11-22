import { apiFetch } from '../../lib/api/client'
import type { FrontDeskDashboard, RoomBoard } from '../../types/front-desk'

export const getFrontDeskDashboard = (signal: AbortSignal) =>
  apiFetch<FrontDeskDashboard>('/api/staff/dashboard/front-desk', { signal })

export const getRoomBoard = (signal: AbortSignal) =>
  apiFetch<RoomBoard>('/api/staff/rooms/board', { signal })
