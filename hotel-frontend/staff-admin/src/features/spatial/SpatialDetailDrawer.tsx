import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { Link } from 'react-router-dom'
import { roomStatusLabel } from '../front-desk/room-status'
import { businessErrorText } from '../../i18n/business-errors'
import { displayError } from '../../i18n/error-display'
import type { Locale } from '../../i18n/locale'
import type { RoomReleaseEligibility } from '../../types/housekeeping'
import { getSpatialReleaseEligibility } from './spatial-api'
import { diagnosticText } from './spatial-labels'
import type { SpatialRoomProjection, SpatialSpaceState } from './spatial-types'

function turnoverLabel(room: SpatialRoomProjection, t: TFunction<'features.spatial'>) {
  if (room.turnoverId == null) return t('turnoverNone')
  if (room.turnoverStatus === 0) return t('turnoverUnclaimed')
  if (room.turnoverStatus === 1) return t('turnoverActive')
  if (room.turnoverStatus === 2 && room.inspectionStatus === 1) return t('turnoverDone')
  if (room.turnoverStatus === 2) return t('inspectionPending')
  if (room.turnoverStatus === 3) return t('turnoverCancelled')
  return t('turnoverUnknown')
}

function inspectionLabel(room: SpatialRoomProjection, t: TFunction<'features.spatial'>) {
  if (room.turnoverId == null && room.inspectionStatus == null) return t('inspectionNone')
  if (room.inspectionStatus === 0) return t('inspectionPending')
  if (room.inspectionStatus === 1) return t('inspectionPassed')
  if (room.inspectionStatus === 2) return t('inspectionFailed')
  return t('inspectionWaiting')
}

export function SpatialDetailDrawer({
  space,
  isPublicFloor,
  canManageBindings,
  refreshToken,
  onOpenBindingManager,
  onClose,
  onAuthFailure,
  t,
  locale,
}: {
  space: SpatialSpaceState | null
  isPublicFloor: boolean
  canManageBindings: boolean
  refreshToken: string
  onOpenBindingManager: (spaceKey: string) => void
  onClose: () => void
  onAuthFailure: (cause: unknown) => void
  t: TFunction<'features.spatial'>
  locale: Locale
}) {
  const verifiedRoom = space?.status === 'VERIFIED' ? space.room : null
  const eligibilityRoomId = verifiedRoom?.roomStatus === 3 ? verifiedRoom.roomId : null
  const [eligibility, setEligibility] = useState<{ roomId: number; token: string; value: RoomReleaseEligibility | null; error: unknown } | null>(null)

  useEffect(() => {
    if (eligibilityRoomId == null) return
    const controller = new AbortController()
    getSpatialReleaseEligibility(eligibilityRoomId, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setEligibility({ roomId: eligibilityRoomId, token: refreshToken, value, error: null })
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof Error && 'status' in cause && ((cause as { status?: number }).status === 401 || (cause as { status?: number }).status === 403)) {
          onAuthFailure(cause)
          return
        }
        setEligibility({ roomId: eligibilityRoomId, token: refreshToken, value: null, error: cause })
      })
    return () => controller.abort()
  }, [eligibilityRoomId, refreshToken, onAuthFailure])

  const currentEligibility = eligibility && eligibility.roomId === eligibilityRoomId ? eligibility : null

  return (
    <aside className="spatial-detail" aria-live="polite" aria-label={t('details')}>
      <div className="spatial-detail-head">
        <h3>{t('details')}</h3>
        {space && <button type="button" className="spatial-close-btn" onClick={onClose} aria-label={t('closeDetails')}>×</button>}
      </div>

      {!space && <p className="spatial-muted">{isPublicFloor ? t('publicFloorNoRooms') : t('selectRoom')}</p>}

      {space && verifiedRoom && (
        <div className="spatial-detail-body">
          <div className="spatial-detail-title">
            <div>
              <small>{verifiedRoom.roomTypeName} · {t('floor', { number: verifiedRoom.floor })}</small>
              <h4>{verifiedRoom.roomNumber}</h4>
            </div>
            <span className={`room-status room-${verifiedRoom.roomStatus}`}>
              {roomStatusLabel(verifiedRoom.roomStatus, locale)}
            </span>
          </div>

          <dl className="spatial-facts">
            <div><dt>{t('spaceKeyLabel')}</dt><dd>{space.spaceKey}</dd></div>
            {verifiedRoom.stayId != null && (
              <div><dt>{t('currentStay')}</dt><dd>#{verifiedRoom.stayId}{verifiedRoom.plannedCheckout ? ` · ${t('plannedCheckout')} ${verifiedRoom.plannedCheckout}` : ''}</dd></div>
            )}
            {verifiedRoom.currentBookingId != null && (
              <div><dt>{t('currentBooking')}</dt><dd>#{verifiedRoom.currentBookingId}</dd></div>
            )}
            {verifiedRoom.upcomingBookingId != null && (
              <div><dt>{t('nextReservation')}</dt><dd>#{verifiedRoom.upcomingBookingId}{verifiedRoom.nextArrival ? ` · ${verifiedRoom.nextArrival}` : ''}</dd></div>
            )}
            <div><dt>{t('cleaning')}</dt><dd>{turnoverLabel(verifiedRoom, t)}</dd></div>
            <div><dt>{t('inspection')}</dt><dd>{inspectionLabel(verifiedRoom, t)}</dd></div>
            <div>
              <dt>{t('blocking')}</dt>
              <dd className={verifiedRoom.blockingWorkOrderCount > 0 ? 'attention-text' : ''}>
                {verifiedRoom.blockingWorkOrderCount > 0
                  ? `${verifiedRoom.blockingWorkOrderCount}${verifiedRoom.blockingWorkOrder ? ` · ${verifiedRoom.blockingWorkOrder}` : ''}`
                  : t('none')}
              </dd>
            </div>
          </dl>

          {verifiedRoom.roomStatus === 3 && (
            <div className="spatial-eligibility-box">
              <strong>{t('releaseEligibility')}</strong>
              {!currentEligibility && <p className="spatial-muted">{t('checkingEligibility')}</p>}
              {currentEligibility?.error != null && (
                <p className="attention-text">{displayError(currentEligibility.error, t('eligibilityFailed'), locale)}</p>
              )}
              {currentEligibility?.value && (
                <p className={currentEligibility.value.allowed ? 'spatial-ok-text' : 'attention-text'}>
                  {currentEligibility.value.allowed
                    ? t('releaseAllowed')
                    : (businessErrorText(currentEligibility.value.reasonCode, locale) || currentEligibility.value.reason || t('releaseBlocked'))}
                </p>
              )}
            </div>
          )}

          <p className="spatial-privacy-note">{t('privacyNotice')}</p>

          <div className="spatial-detail-links">
            <Link to={`/rooms?roomId=${verifiedRoom.roomId}`}>{t('openRoomBoard')}</Link>
            <Link to={`/rooms/timeline?roomId=${verifiedRoom.roomId}`}>{t('openTimeline')}</Link>
            {verifiedRoom.stayId != null && <Link to={`/stays/${verifiedRoom.stayId}`}>{t('openStay')}</Link>}
            {verifiedRoom.currentBookingId != null && <Link to={`/reservations/${verifiedRoom.currentBookingId}`}>{t('openBooking')}</Link>}
            {verifiedRoom.upcomingBookingId != null && <Link to={`/reservations/${verifiedRoom.upcomingBookingId}`}>{t('openNextBooking')}</Link>}
            {(verifiedRoom.roomStatus === 3 || verifiedRoom.turnoverId != null || verifiedRoom.blockingWorkOrderCount > 0) && (
              <Link to={`/housekeeping?roomId=${verifiedRoom.roomId}`}>{t('openHousekeeping')}</Link>
            )}
            {verifiedRoom.blockingWorkOrderCount > 0 && (
              <Link to={`/work-orders?roomId=${verifiedRoom.roomId}`}>{t('openWorkOrders')}</Link>
            )}
            {verifiedRoom.blockingWorkOrderId != null && (
              <Link to={`/work-orders/${verifiedRoom.blockingWorkOrderId}`}>{t('openBlockerOrder')}</Link>
            )}
          </div>

          {canManageBindings && (
            <div className="spatial-detail-admin">
              <button type="button" onClick={() => onOpenBindingManager(space.spaceKey)}>{t('editBinding')}</button>
            </div>
          )}
        </div>
      )}

      {space && !verifiedRoom && (
        <div className="spatial-detail-body">
          <div className="spatial-detail-title">
            <div>
              <small>{t('spaceKeyLabel')}: {space.spaceKey}</small>
              <h4>{space.expectedRoomNumber || space.binding?.verifiedRoomNumber || space.spaceKey}</h4>
            </div>
            <span className={`spatial-status-pill ${space.status === 'NEEDS_REVIEW' ? 'pill-review' : 'pill-unbound'}`}>
              {space.status === 'NEEDS_REVIEW' ? t('statusNeedsReview') : t('statusUnbound')}
            </span>
          </div>

          <p className="warning-banner" role="status">{t('businessDataFrozen')}</p>

          <ul className="spatial-diag-list">
            {space.diagnostics.map((code) => <li key={code}>{diagnosticText(code, t)}</li>)}
          </ul>

          {space.binding && (
            <dl className="spatial-facts">
              <div><dt>{t('verifiedRoom')}</dt><dd>{space.binding.verifiedRoomNumber} ({t('floor', { number: space.binding.verifiedFloor })})</dd></div>
              {space.binding.currentRoomNumber && (
                <div><dt>{t('liveRoom')}</dt><dd>{space.binding.currentRoomNumber} ({t('floor', { number: space.binding.currentRoomFloor ?? 0 })})</dd></div>
              )}
              <div><dt>{t('verifiedVersion')}</dt><dd>{space.binding.verifiedPackageVersion}</dd></div>
            </dl>
          )}

          {space.status === 'UNBOUND_IN_MODEL' && space.candidateRoom && (
            <div className="spatial-candidate-box">
              <strong>{t('candidateHintTitle')}</strong>
              <p>
                {space.candidateRoom.roomNumber} · {space.candidateRoom.roomTypeName} · {t('floor', { number: space.candidateRoom.floor })}
              </p>
              {!space.candidateRoom.floorMatches && <p className="attention-text">{t('candidateFloorConflict')}</p>}
              {space.candidateRoom.alreadyBoundToSpaceKey && (
                <p className="attention-text">{t('candidateAlreadyBound', { spaceKey: space.candidateRoom.alreadyBoundToSpaceKey })}</p>
              )}
              <small>{t('candidateManualConfirmNote')}</small>
            </div>
          )}

          {canManageBindings ? (
            <div className="spatial-detail-admin">
              <button type="button" className="primary-button" onClick={() => onOpenBindingManager(space.spaceKey)}>
                {space.status === 'NEEDS_REVIEW' ? t('reviewBinding') : t('configureBinding')}
              </button>
            </div>
          ) : (
            <p className="spatial-muted">{t('managerRequiredForBinding')}</p>
          )}
        </div>
      )}
    </aside>
  )
}
