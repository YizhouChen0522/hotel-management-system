import type { HotelTimeContext } from '../../types/front-desk'

export type SpatialCamera = {
  position: [number, number, number]
  target: [number, number, number]
  minDistance?: number | null
  maxDistance?: number | null
}

export type SpatialRoom = {
  spaceKey: string
  elementId: string
  expectedRoomNumber?: string | null
}

export type SpatialFloor = {
  floorKey: string
  floorNumber: number | null
  label: Record<string, string>
  modelNode: string
  floorPlan: string
  rooms: SpatialRoom[]
}

export type SpatialManifest = {
  schemaVersion: 1
  packageKey: string
  packageVersion: string
  name: Record<string, string>
  model: string
  camera?: SpatialCamera | null
  assets: { key: string; path: string; sha256: string; mediaType: string }[]
  floors: SpatialFloor[]
}

export type SpatialStateSummary = {
  totalSpaces: number
  verifiedSpaces: number
  needsReviewSpaces: number
  unboundSpaces: number
  totalRooms: number
  mappedRooms: number
  unmappedRooms: number
  orphanBindings: number
}

export type SpatialRoomProjection = {
  roomId: number
  roomNumber: string
  roomTypeId: number
  roomTypeName: string
  floor: number
  roomStatus: number
  stayId: number | null
  currentBookingId: number | null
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

export type SpatialBindingInfo = {
  id: number
  roomId: number
  verifiedRoomNumber: string
  verifiedFloor: number
  verifiedPackageVersion: string
  verifiedAssetDigest: string
  version: number
  verifiedBy: number
  verifiedByName: string | null
  verifiedAt: string
  currentRoomNumber: string | null
  currentRoomFloor: number | null
  currentRoomTypeName: string | null
}

export type SpatialRoomCandidate = {
  roomId: number
  roomNumber: string
  floor: number
  roomTypeName: string
  floorMatches: boolean
  alreadyBoundToSpaceKey: string | null
}

export type SpatialSpaceStatus = 'VERIFIED' | 'UNBOUND_IN_MODEL' | 'NEEDS_REVIEW'

export type SpatialSpaceState = {
  floorKey: string
  floorNumber: number | null
  floorAssetDigest: string
  spaceKey: string
  elementId: string
  expectedRoomNumber: string | null
  status: SpatialSpaceStatus
  diagnostics: string[]
  binding: SpatialBindingInfo | null
  candidateRoom: SpatialRoomCandidate | null
  room: SpatialRoomProjection | null
}

export type SpatialUnmappedRoom = {
  roomId: number
  roomNumber: string
  roomTypeName: string
  floor: number
  roomStatus: number
  stayId: number | null
  currentBookingId: number | null
  upcomingBookingId: number | null
  blockingWorkOrderCount: number
  diagnostic: string
}

export type SpatialRoomOption = {
  roomId: number
  roomNumber: string
  roomTypeName: string
  floor: number
  roomStatus: number
  boundSpaceKey: string | null
}

export type SpatialOrphanBinding = {
  id: number
  spaceKey: string
  roomId: number
  verifiedRoomNumber: string
  verifiedFloor: number
  verifiedPackageVersion: string
  version: number
  currentRoomNumber: string | null
  currentRoomFloor: number | null
  verifiedByName: string | null
  verifiedAt: string
}

export type SpatialState = {
  packageKey: string
  packageVersion: string
  assetDigests: Record<string, string>
  time: HotelTimeContext
  fetchedAt: string
  canManageBindings: boolean
  summary: SpatialStateSummary
  spaces: SpatialSpaceState[]
  unmappedRooms: SpatialUnmappedRoom[]
  availableRooms: SpatialRoomOption[]
  orphanBindings: SpatialOrphanBinding[]
}

export type SpatialBindRequest = {
  roomId: number
  packageKey: string
  packageVersion: string
  assetDigest: string
  expectedVersion: number | null
  reason?: string | null
}

export type SpatialReverifyRequest = {
  packageKey: string
  packageVersion: string
  assetDigest: string
  expectedVersion: number
  reason?: string | null
}

export type SpatialAuditEntry = {
  id: number
  packageKey: string
  spaceKey: string
  action: 'CREATE' | 'UPDATE' | 'REVERIFY' | 'UNBIND' | string
  roomId: number | null
  previousRoomId: number | null
  verifiedRoomNumber: string | null
  previousRoomNumber: string | null
  verifiedFloor: number | null
  previousFloor: number | null
  verifiedPackageVersion: string
  previousPackageVersion: string | null
  verifiedAssetDigest: string | null
  previousAssetDigest: string | null
  actorUserId: number
  actorName: string | null
  reason: string | null
  createTime: string
}
