import { createElement, useEffect, useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import type { SpatialFloor, SpatialManifest, SpatialRoomProjection, SpatialSpaceState } from './spatial-types'
import { readSpatialAsset } from './spatial-api'
import { ApiError } from '../../lib/api/client'
import { roomStatusLabel } from '../front-desk/room-status'
import type { Locale } from '../../i18n/locale'

type GeomKind = 'rect' | 'polygon' | 'polyline' | 'line' | 'circle' | 'ellipse' | 'path'
type GeomNode = { kind: GeomKind; attrs: Record<string, string> }
type RoomArea = { id: string; shapes: GeomNode[]; labelX: number; labelY: number }
type ParsedPlan = { viewBox: string; background: GeomNode[]; rooms: RoomArea[] }

const GEOM_TAGS = new Set<GeomKind>(['rect', 'polygon', 'polyline', 'line', 'circle', 'ellipse', 'path'])
const CLOSED_AREA_TAGS = new Set<GeomKind>(['rect', 'polygon', 'circle', 'ellipse', 'path'])
const SAFE_ATTRS = new Set([
  'id', 'x', 'y', 'rx', 'ry', 'width', 'height', 'points', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'd',
  'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity',
])
const STYLE_MAP: Record<string, string> = {
  'stroke-width': 'strokeWidth',
  'stroke-dasharray': 'strokeDasharray',
  'fill-opacity': 'fillOpacity',
  'stroke-opacity': 'strokeOpacity',
}

function isSafeColor(value: string) {
  return /^(#[a-fA-F0-9]{3}|#[a-fA-F0-9]{6}|none)$/.test(value)
}

function extractNode(element: Element, keepStyle: boolean): GeomNode {
  const kind = element.localName as GeomKind
  if (!GEOM_TAGS.has(kind)) throw Error('Unsupported floor SVG element')
  const attrs: Record<string, string> = {}
  for (const attr of Array.from(element.attributes)) {
    if (!SAFE_ATTRS.has(attr.name)) throw Error('Unsafe floor SVG attribute')
    if (attr.name === 'id') continue
    if (attr.name === 'fill' || attr.name === 'stroke') {
      if (!isSafeColor(attr.value)) throw Error('Unsafe floor SVG color')
      if (keepStyle) attrs[attr.name] = attr.value
      continue
    }
    if (attr.name === 'd') {
      if (!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]{1,20000}$/.test(attr.value)) throw Error('Unsafe floor SVG path')
      attrs.d = attr.value
      continue
    }
    if (attr.name === 'opacity' || attr.name === 'fill-opacity' || attr.name === 'stroke-opacity') {
      const n = Number(attr.value)
      if (!Number.isFinite(n) || n < 0 || n > 1) throw Error('Invalid SVG opacity')
      if (keepStyle) attrs[STYLE_MAP[attr.name] || attr.name] = attr.value
      continue
    }
    if (!/^[-0-9., ]{1,20000}$/.test(attr.value)) throw Error('Invalid SVG numeric attribute')
    const mapped = STYLE_MAP[attr.name] || attr.name
    if (keepStyle || !STYLE_MAP[attr.name]) attrs[mapped] = attr.value
  }
  return { kind, attrs }
}

function shapeCenter(node: GeomNode): [number, number] | null {
  const a = node.attrs
  if (node.kind === 'rect') {
    const x = Number(a.x ?? 0), y = Number(a.y ?? 0), w = Number(a.width), h = Number(a.height)
    if ([x, y, w, h].every(Number.isFinite)) return [x + w / 2, y + h / 2]
  }
  if (node.kind === 'circle' || node.kind === 'ellipse') {
    const cx = Number(a.cx ?? 0), cy = Number(a.cy ?? 0)
    if (Number.isFinite(cx) && Number.isFinite(cy)) return [cx, cy]
  }
  if (node.kind === 'polygon' || node.kind === 'polyline') {
    const nums = (a.points || '').trim().split(/[ ,]+/).map(Number).filter(Number.isFinite)
    if (nums.length >= 4) {
      let sx = 0, sy = 0
      const count = Math.floor(nums.length / 2)
      for (let i = 0; i < count; i++) { sx += nums[i * 2]; sy += nums[i * 2 + 1] }
      return [sx / count, sy / count]
    }
  }
  if (node.kind === 'path' && a.d) {
    const nums = a.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || []
    if (nums.length >= 4) {
      const xs = nums.filter((_, idx) => idx % 2 === 0)
      const ys = nums.filter((_, idx) => idx % 2 === 1)
      return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
    }
  }
  return null
}

function parsePlan(xml: string, floor: SpatialFloor): ParsedPlan {
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml')
  if (doc.querySelector('parsererror, script, foreignObject, image, use, style')) throw Error('Invalid floor SVG')
  const root = doc.documentElement
  const viewBox = root.getAttribute('viewBox')
  const bounds = viewBox?.trim().split(/[\s,]+/).map(Number)
  if (root.localName !== 'svg' || !viewBox || !bounds || bounds.length !== 4
    || bounds.some((value) => !Number.isFinite(value) || Math.abs(value) > 100000)
    || bounds[2] <= 0 || bounds[3] <= 0) throw Error('Invalid floor SVG')

  const allowed = new Set(floor.rooms.map((room) => room.elementId))
  const background: GeomNode[] = []
  const rooms: RoomArea[] = []
  const consumed = new Set<Element>()

  function walk(container: Element) {
    for (const child of Array.from(container.children)) {
      if (consumed.has(child)) continue
      const id = child.getAttribute('id') || ''
      if (id && allowed.has(id)) {
        const shapes: GeomNode[] = []
        if (child.localName === 'g') {
          for (const attr of Array.from(child.attributes)) {
            if (!SAFE_ATTRS.has(attr.name)) throw Error('Unsafe floor SVG group attribute')
          }
          for (const descendant of Array.from(child.querySelectorAll('*'))) {
            consumed.add(descendant)
            if (descendant.localName === 'g') continue
            shapes.push(extractNode(descendant, false))
          }
        } else {
          shapes.push(extractNode(child, false))
        }
        if (!shapes.some((shape) => CLOSED_AREA_TAGS.has(shape.kind))) throw Error('Room geometry has no clickable 2D area')
        const centers = shapes.map(shapeCenter).filter((pt): pt is [number, number] => pt !== null)
        const labelX = centers.length ? centers.reduce((acc, pt) => acc + pt[0], 0) / centers.length : bounds![0] + bounds![2] / 2
        const labelY = centers.length ? centers.reduce((acc, pt) => acc + pt[1], 0) / centers.length : bounds![1] + bounds![3] / 2
        rooms.push({ id, shapes, labelX, labelY })
        consumed.add(child)
      } else if (child.localName === 'g') {
        for (const attr of Array.from(child.attributes)) {
          if (!SAFE_ATTRS.has(attr.name)) throw Error('Unsafe floor SVG group attribute')
        }
        walk(child)
      } else {
        background.push(extractNode(child, true))
      }
    }
  }

  walk(root)
  if (new Set(rooms.map((room) => room.id)).size !== allowed.size || rooms.length !== allowed.size) {
    throw Error('Missing or duplicate room shape')
  }
  return { viewBox, background, rooms }
}

function housekeepingBadge(room: SpatialRoomProjection, t: TFunction<'features.spatial'>): { tag: string; label: string; kind: 'hk' | 'inspect' } | null {
  if (room.turnoverId == null) return null
  if (room.turnoverStatus === 0 || room.turnoverStatus === 1) {
    return { tag: t('badgeCleaning'), label: t('turnoverActive'), kind: 'hk' }
  }
  if (room.turnoverStatus === 2 && room.inspectionStatus !== 1) {
    return { tag: t('badgeInspection'), label: t('inspectionPending'), kind: 'inspect' }
  }
  return null
}

export function FloorPlan({ manifest, floor, spacesByKey, selected, onSelect, onPackageMismatch, t, locale }: {
  manifest: SpatialManifest
  floor: SpatialFloor
  spacesByKey: Map<string, SpatialSpaceState>
  selected: string | null
  onSelect: (spaceKey: string) => void
  onPackageMismatch?: () => void
  t: TFunction<'features.spatial'>
  locale: Locale
}) {
  const [plan, setPlan] = useState<ParsedPlan | null>(null)
  const [error, setError] = useState(false)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const controller = new AbortController()
    readSpatialAsset(manifest, floor.floorPlan, controller.signal).then((bytes) => {
      if (controller.signal.aborted) return
      setPlan(parsePlan(new TextDecoder().decode(bytes), floor))
      setError(false)
      setZoom(1)
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) {
        if (cause instanceof ApiError && cause.status === 409) {
          onPackageMismatch?.()
        }
        setPlan(null)
        setError(true)
      }
    })
    return () => controller.abort()
  }, [manifest, floor, onPackageMismatch])

  const lookup = useMemo(() => new Map(floor.rooms.map((room) => [room.elementId, room.spaceKey])), [floor])

  if (error) return <p role="alert">{t('planFailed')}</p>
  if (!plan) return <p>{t('loading')}</p>

  return <div className="spatial-plan-wrap">
    <div className="spatial-actions">
      <button type="button" aria-label={t('zoomIn')} onClick={() => setZoom((value) => Math.min(value + 0.2, 2.4))}>＋</button>
      <button type="button" aria-label={t('zoomOut')} onClick={() => setZoom((value) => Math.max(value - 0.2, 0.6))}>－</button>
      <button type="button" onClick={() => setZoom(1)}>{t('fit')}</button>
    </div>
    <div className="spatial-plan-scroll"><svg viewBox={plan.viewBox} style={{ width: `${zoom * 100}%` }} role="img" aria-label={t('floorPlan')}>
      <defs>
        <pattern id="spatial-unbound-pattern" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="12" height="12" fill="#f3f4f6" />
          <line x1="0" y1="0" x2="0" y2="12" stroke="#cbd5e1" strokeWidth="4" />
        </pattern>
        <pattern id="spatial-review-pattern" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="12" height="12" fill="#fef3c7" />
          <line x1="0" y1="0" x2="0" y2="12" stroke="#f59e0b" strokeWidth="3" />
        </pattern>
      </defs>
      {plan.background.map((node, index) => createElement(node.kind, {
        key: index,
        fill: node.attrs.fill ?? (index === 0 ? '#f5f2e9' : '#ddd7c8'),
        ...node.attrs,
      }))}
      {plan.rooms.map((area) => {
        const spaceKey = lookup.get(area.id)!
        const space = spacesByKey.get(spaceKey)
        const room = space?.status === 'VERIFIED' ? space.room : null
        const isSelected = selected === spaceKey

        let roomClass = 'spatial-room spatial-room-unbound'
        let label = space?.expectedRoomNumber ? `${space.expectedRoomNumber}?` : spaceKey
        let ariaStatus = t('statusUnbound')
        let hkBadge: { tag: string; label: string; kind: 'hk' | 'inspect' } | null = null
        let workOrderCount = 0

        if (room) {
          roomClass = `spatial-room spatial-room-${room.roomStatus}`
          label = room.roomNumber
          ariaStatus = roomStatusLabel(room.roomStatus, locale)
          hkBadge = housekeepingBadge(room, t)
          workOrderCount = room.blockingWorkOrderCount || 0
        } else if (space?.status === 'NEEDS_REVIEW') {
          roomClass = 'spatial-room spatial-room-review'
          label = `! ${space.binding?.verifiedRoomNumber || space.expectedRoomNumber || spaceKey}`
          ariaStatus = t('statusNeedsReview')
        }

        const badgeParts: string[] = []
        if (hkBadge) badgeParts.push(hkBadge.tag)
        if (workOrderCount > 0) badgeParts.push(`${t('badgeWorkOrder')}${workOrderCount}`)
        const badgeLine = badgeParts.join(' · ')
        const ariaParts = [label, ariaStatus]
        if (hkBadge) ariaParts.push(hkBadge.label)
        if (workOrderCount > 0) ariaParts.push(t('blockingCount', { count: workOrderCount }))

        return <g key={area.id} data-space-key={spaceKey} role="button" tabIndex={0} aria-label={ariaParts.join(' · ')}
          onClick={() => onSelect(spaceKey)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(spaceKey) } }}>
          {area.shapes.map((shape, idx) => createElement(shape.kind, {
            key: idx,
            ...shape.attrs,
            className: `${roomClass} ${isSelected ? 'spatial-selected' : ''}`,
          }))}
          <text x={area.labelX} y={badgeLine ? area.labelY - 8 : area.labelY} textAnchor="middle" dominantBaseline="central" className="spatial-room-label">{label}</text>
          {badgeLine && <text x={area.labelX} y={area.labelY + 15} textAnchor="middle" dominantBaseline="central" className={`spatial-room-badge ${workOrderCount > 0 ? 'spatial-room-badge-alert' : ''}`}>{badgeLine}</text>}
        </g>
      })}
    </svg></div>
  </div>
}
