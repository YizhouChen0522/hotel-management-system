export interface HotelTimeContext {
  zoneId: string
  hotelDate: string
  businessDate: string
  businessDateStatus: string
  reason: string | null
  reasonCode?: string | null
  reasonParams?: Record<string, unknown> | null
}

export interface FrontDeskSummary {
  pendingReservations: number
  todayArrivals: number
  todayDepartures: number
  inHouseGuests: number
  housekeepingRooms: number
  blockedRooms: number
  outstandingFolios: number
  overdueStays: number
}

export interface DashboardReservation {
  bookingId: number
  bookerName: string
  roomTypeName: string
  reservedRoomNumber: string | null
  checkInDate: string
  checkOutDate: string
  guestCount: number
  registeredGuestCount: number
  primaryIdentityComplete: boolean
  depositStatus: string
  contractPrice: number
  createdTime: string
  status: number
}

export interface DashboardStay {
  stayId: number
  bookingId: number
  primaryGuest: string
  roomNumber: string | null
  plannedCheckout: string
  folioBalance: number | null
  folioStatus: number | null
  pendingRefundCount: number
  checkoutAttention: string
  checkoutAttentionCode?: string | null
}

export interface RoomBoardItem {
  roomId: number
  roomNumber: string
  roomTypeId: number
  roomTypeName: string
  floor: number
  roomStatus: number
  stayId: number | null
  currentBookingId: number | null
  primaryGuest: string | null
  plannedCheckout: string | null
  upcomingBookingId: number | null
  nextArrival: string | null
  turnoverId: number | null
  turnoverStatus: number | null
  inspectionStatus: number | null
  blockingWorkOrderCount: number
  blockingWorkOrderId: number | null
  blockingWorkOrder: string | null
}

export interface FrontDeskDashboard {
  time: HotelTimeContext
  summary: FrontDeskSummary
  pendingReservations: DashboardReservation[]
  arrivals: DashboardReservation[]
  departures: DashboardStay[]
  inHouse: DashboardStay[]
  operationalAttention: RoomBoardItem[]
  financialAttention: DashboardStay[]
  overdueStays: DashboardStay[]
}

export interface RoomBoard {
  time: HotelTimeContext
  rooms: RoomBoardItem[]
}
