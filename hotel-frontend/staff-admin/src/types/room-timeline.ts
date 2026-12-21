import type { HotelTimeContext } from './front-desk'

export interface TimelineEvent {
  type: 'BOOKING' | 'STAY' | 'WORK_ORDER' | 'UNAVAILABLE'
  label: string
  bookingId: number | null
  stayId: number | null
  workOrderId: number | null
}

export interface TimelineDay {
  date: string
  events: TimelineEvent[]
}

export interface TimelineRoom {
  roomId: number
  roomNumber: string
  roomTypeId: number
  roomTypeName: string
  floor: number
  roomStatus: number
  dates: TimelineDay[]
}

export interface RoomTimeline {
  time: HotelTimeContext
  startDate: string
  days: number
  page: number
  pageSize: number
  totalRooms: number
  unassignedBookings: number
  roomTypes: { id: number; name: string }[]
  rooms: TimelineRoom[]
}
