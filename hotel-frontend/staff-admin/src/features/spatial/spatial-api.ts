import { apiFetch, ApiError, resolveApiUrl } from '../../lib/api/client'
import { readSession, clearSession } from '../../lib/auth/session'
import type { ApiResult } from '../../types/auth'
import type { RoomReleaseEligibility } from '../../types/housekeeping'
import type {
  SpatialAuditEntry,
  SpatialBindRequest,
  SpatialManifest,
  SpatialReverifyRequest,
  SpatialState,
} from './spatial-types'

let warnedNonSecureDigest = false

export const getSpatialManifest = (signal: AbortSignal) =>
  apiFetch<SpatialManifest | null>('/api/staff/spatial/manifest', { signal })

export const getSpatialState = (signal: AbortSignal) =>
  apiFetch<SpatialState | null>('/api/staff/spatial/state', { signal })

export const upsertSpatialBinding = (spaceKey: string, payload: SpatialBindRequest) =>
  apiFetch<SpatialState>(`/api/staff/spatial/bindings/${encodeURIComponent(spaceKey)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })

export const reverifySpatialBinding = (spaceKey: string, payload: SpatialReverifyRequest) =>
  apiFetch<SpatialState>(`/api/staff/spatial/bindings/${encodeURIComponent(spaceKey)}/reverify`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

export function unbindSpatialRoom(spaceKey: string, packageKey: string, expectedVersion: number, reason?: string) {
  const params = new URLSearchParams({ packageKey, expectedVersion: String(expectedVersion) })
  if (reason && reason.trim()) params.set('reason', reason.trim())
  return apiFetch<SpatialState>(`/api/staff/spatial/bindings/${encodeURIComponent(spaceKey)}?${params}`, {
    method: 'DELETE',
  })
}

export const getSpatialBindingAudit = (signal: AbortSignal, limit = 50) =>
  apiFetch<SpatialAuditEntry[]>(`/api/staff/spatial/bindings/audit?limit=${limit}`, { signal })

export const getSpatialReleaseEligibility = (roomId: number, signal: AbortSignal) =>
  apiFetch<RoomReleaseEligibility>(`/api/admin/rooms/${roomId}/release-eligibility`, { signal })

export async function readSpatialAsset(manifest: SpatialManifest, key: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const asset = manifest.assets.find((item) => item.key === key)
  if (!asset) throw new ApiError('Unknown spatial asset', 404, 'RESOURCE_NOT_FOUND')
  const query = new URLSearchParams({ packageKey: manifest.packageKey, packageVersion: manifest.packageVersion, digest: asset.sha256 })
  const response = await fetch(resolveApiUrl(`/api/staff/spatial/assets/${encodeURIComponent(key)}?${query}`), {
    signal, cache: 'no-store', headers: { Authorization: `Bearer ${readSession()?.token || ''}` },
  })
  if (response.status === 401) clearSession()
  if (!response.ok) {
    let body: ApiResult<unknown> | null = null
    try { body = await response.json() as ApiResult<unknown> } catch { /* non-JSON error */ }
    const error = new ApiError(
      body?.message || 'Spatial asset unavailable',
      response.status,
      body?.errorCode || (response.status === 403 ? 'AUTH_FORBIDDEN' : null),
      body?.errorParams,
    )
    if (response.status === 403) window.dispatchEvent(new CustomEvent('spatial-access-denied', { detail: error }))
    throw error
  }
  const bytes = await response.arrayBuffer()
  if (typeof crypto !== 'undefined' && typeof crypto.subtle?.digest === 'function') {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (value) => value.toString(16).padStart(2, '0')).join('')
    if (hash !== asset.sha256) throw new ApiError('Spatial asset digest mismatch', 409, 'DATA_CONFLICT')
  } else if (!warnedNonSecureDigest) {
    warnedNonSecureDigest = true
    console.warn('Web Crypto subtle.digest unavailable in non-secure HTTP context; relying on authenticated backend SHA-256 verification.')
  }
  signal.throwIfAborted()
  return bytes
}
