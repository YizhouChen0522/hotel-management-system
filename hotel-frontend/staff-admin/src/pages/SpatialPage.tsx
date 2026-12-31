import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FloorPlan } from '../features/spatial/FloorPlan'
import { SpatialBindingManager } from '../features/spatial/SpatialBindingManager'
import { SpatialDetailDrawer } from '../features/spatial/SpatialDetailDrawer'
import { getSpatialManifest, getSpatialState } from '../features/spatial/spatial-api'
import type { SpatialManifest, SpatialSpaceState, SpatialState } from '../features/spatial/spatial-types'
import { roomStatusLabel } from '../features/front-desk/room-status'
import { businessDateStatusLabel } from '../i18n/business-labels'
import { displayError } from '../i18n/error-display'
import type { Locale } from '../i18n/locale'
import { ApiError } from '../lib/api/client'
import '../features/spatial/spatial.css'

const BuildingViewer = lazy(() =>
  import('../features/spatial/BuildingViewer').then((module) => ({ default: module.BuildingViewer })),
)

function resolveRefreshMs() {
  const raw = Number(import.meta.env.VITE_SPATIAL_REFRESH_MS)
  return Number.isFinite(raw) && raw >= 5000 ? raw : 30000
}

const REFRESH_INTERVAL_MS = resolveRefreshMs()

function supportsWebGl() {
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2')
    if (!context) return false
    context.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

function formatClock(timestamp: number, locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp))
}

function hasManifestAssetDrift(manifest: SpatialManifest | null, state: SpatialState | null): boolean {
  if (!manifest || !state) return false
  if (manifest.packageKey !== state.packageKey || manifest.packageVersion !== state.packageVersion) return true
  const liveDigests = state.assetDigests || {}
  if (Object.keys(liveDigests).length !== manifest.assets.length) return true
  return manifest.assets.some((asset) => liveDigests[asset.key] !== asset.sha256)
}

export function SpatialPage() {
  const { t, i18n } = useTranslation('features.spatial')
  const locale: Locale = i18n.language === 'en' ? 'en' : 'zh-CN'

  const [manifestReload, setManifestReload] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [manifest, setManifest] = useState<SpatialManifest | null>(null)
  const [state, setState] = useState<SpatialState | null>(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [staleError, setStaleError] = useState<unknown>(null)
  const [isStaleClock, setIsStaleClock] = useState(false)
  const [pausedByHidden, setPausedByHidden] = useState(() => typeof document !== 'undefined' && document.hidden)

  const [floorKey, setFloorKey] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [errorCause, setErrorCause] = useState<unknown>(null)
  const [webgl] = useState(supportsWebGl)
  const [modelFailed, setModelFailed] = useState(false)

  const [managerOpen, setManagerOpen] = useState(false)
  const [focusedSpaceKey, setFocusedSpaceKey] = useState<string | null>(null)
  const [showUnmapped, setShowUnmapped] = useState(false)
  const [assetMismatch, setAssetMismatch] = useState(false)

  const manifestRef = useRef<SpatialManifest | null>(null)
  const lastUpdatedRef = useRef<number | null>(null)
  const stateAbortRef = useRef<AbortController | null>(null)

  const clearProtectedData = useCallback((cause: unknown) => {
    stateAbortRef.current?.abort()
    manifestRef.current = null
    lastUpdatedRef.current = null
    setManifest(null)
    setState(null)
    setLastUpdatedAt(null)
    setStaleError(null)
    setIsStaleClock(false)
    setSelected(null)
    setFloorKey(null)
    setManagerOpen(false)
    setErrorCause(cause)
    setLoaded(true)
  }, [])

  const fallbackToFloor = useCallback(() => {
    setModelFailed(true)
    setFloorKey((current) => current || manifestRef.current?.floors[0]?.floorKey || null)
  }, [])

  useEffect(() => {
    const denied = (event: Event) => {
      const detail = event instanceof CustomEvent ? event.detail : null
      clearProtectedData(detail || new ApiError('Forbidden', 403, 'AUTH_FORBIDDEN'))
    }
    window.addEventListener('spatial-access-denied', denied)
    return () => window.removeEventListener('spatial-access-denied', denied)
  }, [clearProtectedData])

  const fetchStateOnly = useCallback(async (isBackground: boolean) => {
    if (!manifestRef.current) return
    stateAbortRef.current?.abort()
    const controller = new AbortController()
    stateAbortRef.current = controller
    if (!isBackground) setRefreshing(true)
    try {
      const nextState = await getSpatialState(controller.signal)
      if (controller.signal.aborted) return
      if (!nextState) {
        clearProtectedData(null)
        return
      }
      setState(nextState)
      const now = Date.now()
      lastUpdatedRef.current = now
      setLastUpdatedAt(now)
      setStaleError(null)
      setIsStaleClock(false)
      // Preserve valid selection and floor; clear selection only if space no longer exists in manifest
      setSelected((current) => (current && nextState.spaces.some((s) => s.spaceKey === current) ? current : null))
    } catch (cause: unknown) {
      if (controller.signal.aborted) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        clearProtectedData(cause)
        return
      }
      setStaleError(cause)
    } finally {
      if (!controller.signal.aborted) setRefreshing(false)
    }
  }, [clearProtectedData])

  // Load manifest + initial state ONLY on mount or explicit "Reload model configuration"
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getSpatialManifest(controller.signal), getSpatialState(controller.signal)])
      .then(([loadedManifest, loadedState]) => {
        if (controller.signal.aborted) return
        manifestRef.current = loadedManifest
        setManifest(loadedManifest)
        setState(loadedManifest ? loadedState : null)
        const now = loadedManifest && loadedState ? Date.now() : null
        lastUpdatedRef.current = now
        setLastUpdatedAt(now)
        setStaleError(null)
        setIsStaleClock(false)
        setErrorCause(null)
        setSelected(null)
        setHovered(null)
        setModelFailed(false)
        setManagerOpen(false)
        setAssetMismatch(false)
        setFloorKey(!webgl ? loadedManifest?.floors[0]?.floorKey || null : null)
        setLoaded(true)
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        clearProtectedData(cause)
      })
    return () => {
      controller.abort()
      stateAbortRef.current?.abort()
    }
  }, [webgl, manifestReload, clearProtectedData])

  // Visibility-aware 30s auto-polling & staleness monitor (never reloads GLB or resets camera)
  useEffect(() => {
    if (!manifest) return

    const onVisibilityChange = () => {
      const hidden = document.hidden
      setPausedByHidden(hidden)
      if (!hidden) {
        const elapsed = lastUpdatedRef.current ? Date.now() - lastUpdatedRef.current : REFRESH_INTERVAL_MS
        if (elapsed >= REFRESH_INTERVAL_MS) {
          void fetchStateOnly(true)
        }
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    const pollTimer = window.setInterval(() => {
      if (!document.hidden && manifestRef.current) {
        void fetchStateOnly(true)
      }
    }, REFRESH_INTERVAL_MS)

    const staleTimer = window.setInterval(() => {
      if (lastUpdatedRef.current != null && Date.now() - lastUpdatedRef.current > REFRESH_INTERVAL_MS * 2.5) {
        setIsStaleClock(true)
      }
    }, 5000)

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearInterval(pollTimer)
      window.clearInterval(staleTimer)
    }
  }, [manifest, fetchStateOnly])

  const spacesByKey = useMemo(() => {
    const map = new Map<string, SpatialSpaceState>()
    for (const item of state?.spaces || []) {
      map.set(item.spaceKey, item)
    }
    return map
  }, [state])

  const errorMessage = errorCause ? displayError(errorCause, t('loadFailed'), locale) : ''
  const staleMessage = staleError ? displayError(staleError, t('refreshFailed'), locale) : ''
  const floor = manifest?.floors.find((item) => item.floorKey === floorKey)
  const hoveredFloor = manifest?.floors.find((item) => item.floorKey === hovered)
  const selectedSpace = selected ? spacesByKey.get(selected) ?? null : null
  const packageDrift = assetMismatch || hasManifestAssetDrift(manifest, state)
  const modelAssetSha = manifest?.assets.find((item) => item.key === manifest.model)?.sha256 || ''
  const floorAssetSha = floor ? (manifest?.assets.find((item) => item.key === floor.floorPlan)?.sha256 || '') : ''

  const triggerReloadManifest = useCallback(() => {
    stateAbortRef.current?.abort()
    manifestRef.current = null
    setManifest(null)
    setState(null)
    setSelected(null)
    setErrorCause(null)
    setStaleError(null)
    setAssetMismatch(false)
    setLoaded(false)
    setManifestReload((value) => value + 1)
  }, [])

  const handleAssetMismatch = useCallback(() => {
    setAssetMismatch(true)
  }, [])

  function selectFloor(key: string) {
    setFloorKey(key)
    setSelected(null)
  }

  function openBindingFor(spaceKey: string) {
    setFocusedSpaceKey(spaceKey)
    setManagerOpen(true)
  }

  function handleStateUpdated(next: SpatialState) {
    setState(next)
    const now = Date.now()
    lastUpdatedRef.current = now
    setLastUpdatedAt(now)
    setStaleError(null)
    setIsStaleClock(false)
  }

  return (
    <section className="spatial-page">
      <div className="page-heading">
        <div>
          <p className="kicker">{t('prototype')}</p>
          <h2>{t('title')}</h2>
          <p>{t('description')}</p>
        </div>
        <div className="actions">
          {manifest && (
            <button type="button" disabled={refreshing} onClick={() => void fetchStateOnly(false)}>
              {t(refreshing ? 'refreshingStatus' : 'refreshStatus')}
            </button>
          )}
          {state?.canManageBindings && (
            <button
              type="button"
              aria-pressed={managerOpen}
              onClick={() => { setFocusedSpaceKey(null); setManagerOpen((v) => !v) }}
            >
              {t(managerOpen ? 'closeManager' : 'manageBindings')}
            </button>
          )}
          <button type="button" onClick={triggerReloadManifest}>
            {t('reload')}
          </button>
          <Link to="/rooms">{t('roomBoard')}</Link>
          <Link to="/rooms/timeline">{t('openTimeline')}</Link>
        </div>
      </div>

      {errorMessage && <p role="alert" className="error-banner">{errorMessage}</p>}
      {!manifest && !errorMessage && <p>{t(loaded ? 'unconfigured' : 'loading')}</p>}

      {manifest && state && (
        <>
          <div className="spatial-meta-bar">
            <span>{t('businessDate')} <strong>{state.time.businessDate}</strong></span>
            <span>{t('hotelDate')} <strong>{state.time.hotelDate}</strong></span>
            <span>{businessDateStatusLabel(state.time.businessDateStatus, locale)}</span>
            {lastUpdatedAt != null && (
              <span>{t('lastUpdated', { time: formatClock(lastUpdatedAt, locale) })}</span>
            )}
            <span className="spatial-muted">
              {pausedByHidden
                ? t('pollingPaused')
                : t('autoRefreshHint', { seconds: Math.round(REFRESH_INTERVAL_MS / 1000) })}
            </span>
          </div>

          {state.time.businessDateStatus !== 'CURRENT' && (
            <p className="warning-banner" role="alert">
              {t('timeWarning')}: {state.time.reason || businessDateStatusLabel(state.time.businessDateStatus, locale)}
            </p>
          )}

          {packageDrift && (
            <div className="warning-banner spatial-stale-banner" role="alert">
              <span>{t('packageVersionChangedWarning')}</span>
              <button type="button" onClick={triggerReloadManifest}>{t('reload')}</button>
            </div>
          )}

          {(staleError != null || isStaleClock) && (
            <div className="warning-banner spatial-stale-banner" role="alert">
              <span>{staleMessage || t('staleDataWarning')}</span>
              <button type="button" onClick={() => void fetchStateOnly(false)}>{t('retryRefresh')}</button>
            </div>
          )}

          <div className="spatial-summary-strip" aria-label={t('diagnosticsSummary')}>
            <span>{t('summaryVerified', { verified: state.summary.verifiedSpaces, total: state.summary.totalSpaces })}</span>
            {state.summary.unboundSpaces > 0 && (
              <span className="spatial-chip chip-unbound">{t('summaryUnbound', { count: state.summary.unboundSpaces })}</span>
            )}
            {state.summary.needsReviewSpaces > 0 && (
              <span className="spatial-chip chip-review">{t('summaryNeedsReview', { count: state.summary.needsReviewSpaces })}</span>
            )}
            {state.summary.unmappedRooms > 0 && (
              <button type="button" className="spatial-chip chip-unmapped" onClick={() => setShowUnmapped((v) => !v)}>
                {t('summaryUnmappedRooms', { count: state.summary.unmappedRooms })}
              </button>
            )}
            {state.summary.orphanBindings > 0 && (
              <span className="spatial-chip chip-review">{t('summaryOrphans', { count: state.summary.orphanBindings })}</span>
            )}
          </div>

          {showUnmapped && state.unmappedRooms.length > 0 && (
            <section className="spatial-unmapped-panel" aria-label={t('unmappedRoomsTitle')}>
              <div className="spatial-manager-head">
                <div>
                  <h3>{t('unmappedRoomsTitle')} ({state.unmappedRooms.length})</h3>
                  <p className="spatial-muted">{t('unmappedRoomsDesc')}</p>
                </div>
                <button type="button" onClick={() => setShowUnmapped(false)}>{t('hideUnmapped')}</button>
              </div>
              <div className="spatial-unmapped-grid">
                {state.unmappedRooms.map((item) => (
                  <article key={item.roomId} className="spatial-unmapped-card">
                    <div className="spatial-unmapped-head">
                      <strong>{item.roomNumber}</strong>
                      <span className={`room-status room-${item.roomStatus}`}>{roomStatusLabel(item.roomStatus, locale)}</span>
                    </div>
                    <small>{item.roomTypeName} · {t('floor', { number: item.floor })}</small>
                    <div className="spatial-unmapped-links">
                      <Link to={`/rooms?roomId=${item.roomId}`}>{t('openRoomBoard')}</Link>
                      {item.stayId != null && <Link to={`/stays/${item.stayId}`}>{t('openStay')}</Link>}
                      {item.blockingWorkOrderCount > 0 && <Link to={`/work-orders?roomId=${item.roomId}`}>{t('openWorkOrders')}</Link>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {managerOpen && state.canManageBindings && !packageDrift && (
            <SpatialBindingManager
              manifest={manifest}
              state={state}
              focusedSpaceKey={focusedSpaceKey}
              onStateUpdated={handleStateUpdated}
              onClose={() => setManagerOpen(false)}
              t={t}
              locale={locale}
            />
          )}

          <div className="spatial-toolbar">
            <button type="button" onClick={() => { setFloorKey(null); setSelected(null) }} disabled={!webgl || modelFailed}>
              {t('building')}
            </button>
            {manifest.floors.map((item) => (
              <button
                type="button"
                key={item.floorKey}
                onClick={() => selectFloor(item.floorKey)}
                aria-pressed={floorKey === item.floorKey}
              >
                {item.label[locale] || item.label['zh-CN']}
              </button>
            ))}
          </div>

          {(!webgl || modelFailed) && (
            <p role="status" className="warning-banner">{t(modelFailed ? 'modelFallback' : 'webglFallback')}</p>
          )}

          <div className="spatial-layout">
            <div className="spatial-main">
              {!floor && webgl && !modelFailed && (
                <Suspense fallback={<p>{t('loading')}</p>}>
                  <BuildingViewer
                    key={`${manifest.packageKey}/${manifest.packageVersion}/${modelAssetSha}`}
                    manifest={manifest}
                    floors={manifest.floors}
                    onSelect={selectFloor}
                    onHover={setHovered}
                    onError={fallbackToFloor}
                    resetLabel={t('resetView')}
                  />
                </Suspense>
              )}
              {!floor && webgl && (
                <p>
                  {hoveredFloor
                    ? t('hoverFloor', { label: hoveredFloor.label[locale] || hoveredFloor.label['zh-CN'] })
                    : t('buildingHint')}
                </p>
              )}
              {floor && (
                <>
                  <h3>{floor.label[locale] || floor.label['zh-CN']}</h3>
                  <FloorPlan
                    key={`${manifest.packageKey}/${manifest.packageVersion}/${floor.floorKey}/${floorAssetSha}`}
                    manifest={manifest}
                    floor={floor}
                    spacesByKey={spacesByKey}
                    selected={selected}
                    onSelect={setSelected}
                    onPackageMismatch={handleAssetMismatch}
                    t={t}
                    locale={locale}
                  />
                </>
              )}
            </div>

            <SpatialDetailDrawer
              space={selectedSpace}
              isPublicFloor={Boolean(floor && floor.rooms.length === 0)}
              canManageBindings={state.canManageBindings && !packageDrift}
              refreshToken={state.fetchedAt}
              onOpenBindingManager={openBindingFor}
              onClose={() => setSelected(null)}
              onAuthFailure={clearProtectedData}
              t={t}
              locale={locale}
            />
          </div>

          <div className="spatial-legend">
            {[0, 1, 2, 3, 4].map((status) => (
              <span key={status}>
                <i className={`spatial-room-${status}`} />
                {roomStatusLabel(status, locale)}
              </span>
            ))}
            <span><i className="spatial-legend-unbound" />{t('statusUnbound')}</span>
            <span><i className="spatial-legend-review" />{t('statusNeedsReview')}</span>
            <span className="spatial-muted">{t('legendBadges')}</span>
          </div>
        </>
      )}
    </section>
  )
}
