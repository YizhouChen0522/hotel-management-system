import type { TFunction } from 'i18next'

export function diagnosticText(code: string, t: TFunction<'features.spatial'>) {
  const map: Record<string, string> = {
    UNBOUND_IN_MODEL: 'diagUnboundInModel',
    UNMAPPED_IN_DB: 'diagUnmappedInDb',
    ROOM_NUMBER_CHANGED: 'diagRoomNumberChanged',
    FLOOR_MISMATCH: 'diagFloorMismatch',
    MODEL_VERSION_MISMATCH: 'diagModelVersionMismatch',
    ASSET_DIGEST_CHANGED: 'diagAssetDigestChanged',
    DUPLICATE_BINDING: 'diagDuplicateBinding',
    ROOM_MISSING: 'diagRoomMissing',
  }
  return map[code] ? t(map[code]) : code
}
