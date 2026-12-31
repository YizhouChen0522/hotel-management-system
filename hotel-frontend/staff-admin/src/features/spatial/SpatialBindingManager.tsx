import { useEffect, useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { displayError } from '../../i18n/error-display'
import type { Locale } from '../../i18n/locale'
import { dateTime } from '../reservation/format'
import {
  getSpatialBindingAudit,
  reverifySpatialBinding,
  unbindSpatialRoom,
  upsertSpatialBinding,
} from './spatial-api'
import { diagnosticText } from './spatial-labels'
import type { SpatialAuditEntry, SpatialManifest, SpatialSpaceState, SpatialState } from './spatial-types'

type FilterKind = 'ALL' | 'NEEDS_REVIEW' | 'UNBOUND_IN_MODEL' | 'VERIFIED'

function auditActionText(action: string, t: TFunction<'features.spatial'>) {
  const map: Record<string, string> = {
    CREATE: 'auditActionCreate',
    UPDATE: 'auditActionUpdate',
    REVERIFY: 'auditActionReverify',
    UNBIND: 'auditActionUnbind',
  }
  return map[action] ? t(map[action]) : action
}

export function SpatialBindingManager({
  manifest,
  state,
  focusedSpaceKey,
  onStateUpdated,
  onClose,
  t,
  locale,
}: {
  manifest: SpatialManifest
  state: SpatialState
  focusedSpaceKey: string | null
  onStateUpdated: (next: SpatialState) => void
  onClose: () => void
  t: TFunction<'features.spatial'>
  locale: Locale
}) {
  const [filter, setFilter] = useState<FilterKind>('ALL')
  const [selectedRooms, setSelectedRooms] = useState<Record<string, string>>({})
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [errorCause, setErrorCause] = useState<unknown>(null)
  const [noticeKey, setNoticeKey] = useState<{ key: string; params?: Record<string, unknown> } | null>(null)
  const [showAudit, setShowAudit] = useState(false)
  const [auditState, setAuditState] = useState<{ fetchedAt: string; rows: SpatialAuditEntry[] } | null>(null)

  const floorLabelByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const floor of manifest.floors) {
      map.set(floor.floorKey, floor.label[locale] || floor.label['zh-CN'] || floor.floorKey)
    }
    return map
  }, [manifest, locale])

  useEffect(() => {
    if (!showAudit) return
    const controller = new AbortController()
    getSpatialBindingAudit(controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setAuditState({ fetchedAt: state.fetchedAt, rows }) })
      .catch((cause) => { if (!controller.signal.aborted) setErrorCause(cause) })
    return () => controller.abort()
  }, [showAudit, state.fetchedAt])

  const auditRows = auditState?.rows ?? []
  const auditLoading = showAudit && auditState?.fetchedAt !== state.fetchedAt

  const filteredSpaces = useMemo(() => state.spaces.filter((space) => {
    if (filter !== 'ALL' && space.status !== filter) return false
    return true
  }), [state.spaces, filter])

  function effectiveRoomSelection(space: SpatialSpaceState): string {
    if (selectedRooms[space.spaceKey] !== undefined) return selectedRooms[space.spaceKey]
    if (space.binding) return String(space.binding.roomId)
    if (space.candidateRoom && space.candidateRoom.floorMatches && !space.candidateRoom.alreadyBoundToSpaceKey) {
      return String(space.candidateRoom.roomId)
    }
    return ''
  }

  async function runAction(
    key: string,
    action: () => Promise<SpatialState>,
    successKey: string,
    successParams?: Record<string, unknown>,
  ) {
    setBusyKey(key)
    setErrorCause(null)
    setNoticeKey(null)
    try {
      const updated = await action()
      onStateUpdated(updated)
      setNoticeKey({ key: successKey, params: successParams })
      setReasons((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    } catch (cause) {
      setErrorCause(cause)
    } finally {
      setBusyKey(null)
    }
  }

  function handleBind(space: SpatialSpaceState, roomIdOverride?: number) {
    const chosen = roomIdOverride ?? Number(effectiveRoomSelection(space))
    if (!chosen) return
    void runAction(
      space.spaceKey,
      () => upsertSpatialBinding(space.spaceKey, {
        roomId: chosen,
        packageKey: state.packageKey,
        packageVersion: state.packageVersion,
        assetDigest: space.floorAssetDigest,
        expectedVersion: space.binding ? space.binding.version : null,
        reason: reasons[space.spaceKey] || null,
      }),
      'bindingSaved',
      { spaceKey: space.spaceKey },
    )
  }

  function handleReverify(space: SpatialSpaceState) {
    if (!space.binding) return
    void runAction(
      space.spaceKey,
      () => reverifySpatialBinding(space.spaceKey, {
        packageKey: state.packageKey,
        packageVersion: state.packageVersion,
        assetDigest: space.floorAssetDigest,
        expectedVersion: space.binding!.version,
        reason: reasons[space.spaceKey] || null,
      }),
      'bindingReverified',
      { spaceKey: space.spaceKey },
    )
  }

  function handleUnbind(spaceKey: string, expectedVersion: number) {
    void runAction(
      spaceKey,
      () => unbindSpatialRoom(spaceKey, state.packageKey, expectedVersion, reasons[spaceKey]),
      'bindingUnbound',
      { spaceKey },
    )
  }

  const errorMessage = errorCause ? displayError(errorCause, t('bindingActionFailed'), locale) : ''
  const noticeMessage = noticeKey ? (noticeKey.params ? t(noticeKey.key, noticeKey.params) : t(noticeKey.key)) : ''

  return (
    <section className="spatial-manager-panel" aria-label={t('bindingManagerTitle')}>
      <div className="spatial-manager-head">
        <div>
          <h3>{t('bindingManagerTitle')}</h3>
          <p className="spatial-muted">{t('bindingManagerSubtitle', { packageKey: state.packageKey, version: state.packageVersion })}</p>
        </div>
        <div className="actions">
          <button type="button" onClick={() => setShowAudit((v) => !v)}>
            {t(showAudit ? 'hideAudit' : 'showAudit')}
          </button>
          <button type="button" onClick={onClose}>{t('closeManager')}</button>
        </div>
      </div>

      {errorMessage && <p role="alert" className="error-banner">{errorMessage}</p>}
      {noticeMessage && <p role="status" className="success-banner">{noticeMessage}</p>}

      <div className="spatial-manager-filters">
        {(['ALL', 'NEEDS_REVIEW', 'UNBOUND_IN_MODEL', 'VERIFIED'] as FilterKind[]).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={filter === kind}
            onClick={() => setFilter(kind)}
          >
            {kind === 'ALL' && `${t('filterAll')} (${state.summary.totalSpaces})`}
            {kind === 'NEEDS_REVIEW' && `${t('statusNeedsReview')} (${state.summary.needsReviewSpaces})`}
            {kind === 'UNBOUND_IN_MODEL' && `${t('statusUnbound')} (${state.summary.unboundSpaces})`}
            {kind === 'VERIFIED' && `${t('statusVerified')} (${state.summary.verifiedSpaces})`}
          </button>
        ))}
      </div>

      <div className="spatial-manager-table-wrap">
        <table className="spatial-manager-table">
          <thead>
            <tr>
              <th>{t('colSpace')}</th>
              <th>{t('colStatus')}</th>
              <th>{t('colCurrentBinding')}</th>
              <th>{t('colAssignRoom')}</th>
              <th>{t('colActions')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredSpaces.map((space) => {
              const chosenRoomId = effectiveRoomSelection(space)
              const busy = busyKey === space.spaceKey
              const isFocused = focusedSpaceKey === space.spaceKey
              const canReverify = space.status === 'NEEDS_REVIEW'
                && space.binding != null
                && space.binding.currentRoomFloor != null
                && (space.floorNumber == null || space.floorNumber === space.binding.currentRoomFloor)
              const canConfirmCandidate = space.status === 'UNBOUND_IN_MODEL'
                && space.candidateRoom != null
                && space.candidateRoom.floorMatches
                && !space.candidateRoom.alreadyBoundToSpaceKey

              return (
                <tr key={space.spaceKey} className={isFocused ? 'spatial-row-focused' : ''} data-manager-space={space.spaceKey}>
                  <td>
                    <strong>{space.spaceKey}</strong>
                    <div className="spatial-cell-sub">
                      {floorLabelByKey.get(space.floorKey)}
                      {space.expectedRoomNumber ? ` · ${t('expectedNumber')}: ${space.expectedRoomNumber}` : ''}
                    </div>
                  </td>
                  <td>
                    <span className={`spatial-status-pill ${space.status === 'VERIFIED' ? 'pill-verified' : space.status === 'NEEDS_REVIEW' ? 'pill-review' : 'pill-unbound'}`}>
                      {space.status === 'VERIFIED' ? t('statusVerified') : space.status === 'NEEDS_REVIEW' ? t('statusNeedsReview') : t('statusUnbound')}
                    </span>
                    {space.diagnostics.length > 0 && (
                      <div className="spatial-cell-sub">
                        {space.diagnostics.map((code) => diagnosticText(code, t)).join('; ')}
                      </div>
                    )}
                  </td>
                  <td>
                    {space.binding ? (
                      <>
                        <strong>{space.binding.verifiedRoomNumber}</strong> ({t('floor', { number: space.binding.verifiedFloor })})
                        {space.binding.currentRoomNumber && space.binding.currentRoomNumber !== space.binding.verifiedRoomNumber && (
                          <div className="attention-text">{t('liveNumberNow', { roomNumber: space.binding.currentRoomNumber })}</div>
                        )}
                        {space.binding.currentRoomFloor != null && space.binding.currentRoomFloor !== space.binding.verifiedFloor && (
                          <div className="attention-text">{t('liveFloorNow', { floor: space.binding.currentRoomFloor })}</div>
                        )}
                        <div className="spatial-cell-sub">
                          {`v${space.binding.verifiedPackageVersion}`} · {space.binding.verifiedByName || `#${space.binding.verifiedBy}`} · {dateTime(space.binding.verifiedAt, locale)}
                        </div>
                      </>
                    ) : space.candidateRoom ? (
                      <div className="spatial-cell-sub">
                        {t('candidateLabel')}: <strong>{space.candidateRoom.roomNumber}</strong> ({t('floor', { number: space.candidateRoom.floor })})
                        {!space.candidateRoom.floorMatches && <span className="attention-text"> · {t('candidateFloorConflict')}</span>}
                        {space.candidateRoom.alreadyBoundToSpaceKey && (
                          <span className="attention-text"> · {t('candidateAlreadyBound', { spaceKey: space.candidateRoom.alreadyBoundToSpaceKey })}</span>
                        )}
                      </div>
                    ) : (
                      <span className="spatial-muted">{t('none')}</span>
                    )}
                  </td>
                  <td>
                    <div className="spatial-assign-controls">
                      <select
                        aria-label={t('selectRoomForSpace', { spaceKey: space.spaceKey })}
                        value={chosenRoomId}
                        disabled={busy}
                        onChange={(event) => setSelectedRooms((prev) => ({ ...prev, [space.spaceKey]: event.target.value }))}
                      >
                        <option value="">{t('choosePmsRoom')}</option>
                        {state.availableRooms.map((option) => (
                          <option key={option.roomId} value={String(option.roomId)}>
                            {option.roomNumber} · {option.roomTypeName} · {t('floor', { number: option.floor })}
                            {option.boundSpaceKey && option.boundSpaceKey !== space.spaceKey
                              ? ` (${t('boundToTag', { spaceKey: option.boundSpaceKey })})`
                              : ''}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={200}
                        placeholder={t('reasonPlaceholder')}
                        value={reasons[space.spaceKey] ?? ''}
                        disabled={busy}
                        onChange={(event) => setReasons((prev) => ({ ...prev, [space.spaceKey]: event.target.value }))}
                      />
                    </div>
                  </td>
                  <td>
                    <div className="spatial-row-actions">
                      {canConfirmCandidate && (
                        <button type="button" className="primary-button" disabled={busy}
                          onClick={() => handleBind(space, space.candidateRoom!.roomId)}>
                          {t('confirmCandidate')}
                        </button>
                      )}
                      <button type="button" disabled={busy || !chosenRoomId}
                        onClick={() => handleBind(space)}>
                        {space.binding ? t('saveReassignment') : t('confirmBinding')}
                      </button>
                      {canReverify && (
                        <button type="button" className="primary-button" disabled={busy}
                          onClick={() => handleReverify(space)}>
                          {t('reverifyBinding')}
                        </button>
                      )}
                      {space.binding && (
                        <button type="button" disabled={busy}
                          onClick={() => handleUnbind(space.spaceKey, space.binding!.version)}>
                          {t('unbind')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {state.orphanBindings.length > 0 && (
        <div className="spatial-orphan-box">
          <h4>{t('orphanBindingsTitle')} ({state.orphanBindings.length})</h4>
          <p className="spatial-muted">{t('orphanBindingsDesc')}</p>
          <ul className="spatial-orphan-list">
            {state.orphanBindings.map((orphan) => (
              <li key={orphan.id}>
                <span>
                  <strong>{orphan.spaceKey}</strong> → {orphan.verifiedRoomNumber} ({t('floor', { number: orphan.verifiedFloor })}) · {`v${orphan.verifiedPackageVersion}`}
                </span>
                <button
                  type="button"
                  disabled={busyKey === orphan.spaceKey}
                  onClick={() => handleUnbind(orphan.spaceKey, orphan.version)}
                >
                  {t('unbind')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showAudit && (
        <div className="spatial-audit-box">
          <h4>{t('auditTitle')}</h4>
          {auditLoading && <p className="spatial-muted">{t('loading')}</p>}
          {!auditLoading && auditRows.length === 0 && <p className="spatial-muted">{t('auditEmpty')}</p>}
          {!auditLoading && auditRows.length > 0 && (
            <div className="spatial-manager-table-wrap">
              <table className="spatial-manager-table">
                <thead>
                  <tr>
                    <th>{t('auditTime')}</th>
                    <th>{t('auditAction')}</th>
                    <th>{t('colSpace')}</th>
                    <th>{t('auditRoom')}</th>
                    <th>{t('auditActor')}</th>
                    <th>{t('auditReason')}</th>
                  </tr>
                </thead>
                <tbody>
                  {auditRows.map((entry) => {
                    const beforeRoom = entry.previousRoomNumber
                      ? `${entry.previousRoomNumber}${entry.previousFloor != null ? ` (${t('floor', { number: entry.previousFloor })})` : ''}`
                      : null
                    const afterRoom = entry.verifiedRoomNumber
                      ? `${entry.verifiedRoomNumber}${entry.verifiedFloor != null ? ` (${t('floor', { number: entry.verifiedFloor })})` : ''}`
                      : null
                    const roomTrace = beforeRoom && afterRoom
                      ? `${beforeRoom} → ${afterRoom}`
                      : (afterRoom || (beforeRoom ? `${beforeRoom} → ${t('none')}` : t('none')))
                    const versionChanged = entry.previousPackageVersion && entry.previousPackageVersion !== entry.verifiedPackageVersion
                    const digestChanged = entry.previousAssetDigest && entry.verifiedAssetDigest && entry.previousAssetDigest !== entry.verifiedAssetDigest
                    return (
                      <tr key={entry.id}>
                        <td>{dateTime(entry.createTime, locale)}</td>
                        <td>{auditActionText(entry.action, t)}</td>
                        <td>
                          {entry.spaceKey}
                          <div className="spatial-cell-sub">
                            {versionChanged
                              ? `${`v${entry.previousPackageVersion}`} → ${`v${entry.verifiedPackageVersion}`}`
                              : `v${entry.verifiedPackageVersion}`}
                            {digestChanged ? ` · ${entry.previousAssetDigest!.slice(0, 8)} → ${entry.verifiedAssetDigest!.slice(0, 8)}` : ''}
                          </div>
                        </td>
                        <td>{roomTrace}</td>
                        <td>{entry.actorName || `#${entry.actorUserId}`}</td>
                        <td>{entry.reason || t('none')}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
