import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../lib/api/client'
import { dateTime } from '../features/reservation/format'
import {
  acceptTurnover,
  acknowledgeHousekeepingTask,
  claimHousekeepingTask,
  completeTurnover,
  completeReworkCleaning,
  decideInspection,
  getHousekeepingTask,
  getRoom,
  getRoomReleaseEligibility,
  getTurnover,
  listBlockingWorkOrders,
  listCleaningRecords,
  listInspections,
  listTurnovers,
  releaseRoom,
} from '../features/housekeeping/housekeeping-api'
import type { HousekeepingRow, RoomReleaseEligibility } from '../types/housekeeping'
import type { Room } from '../types/reservation'
import type { RoomWorkOrder } from '../types/housekeeping'
import { readSession } from '../lib/auth/session'
import { useLocale } from '../i18n/useLocale'
import type { Locale } from '../i18n/locale'
import { roomStatusLabel } from '../features/front-desk/room-status'

const PAGE_SIZE = 10

export function HousekeepingPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.housekeeping.housekeeping_copy', lng: locale }), [locale])
  const [searchParams] = useSearchParams()
  const roomFilter = Number(searchParams.get('roomId')) || null
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [rows, setRows] = useState<HousekeepingRow[]>([])
  const [total, setTotal] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [failureReasons, setFailureReasons] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [standaloneRoom, setStandaloneRoom] = useState<Room | null>(null)
  const [standaloneBlockers, setStandaloneBlockers] = useState<RoomWorkOrder[]>([])
  const [standaloneRelease, setStandaloneRelease] = useState<RoomReleaseEligibility | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await listTurnovers(
        page,
        PAGE_SIZE,
        status === '' ? undefined : Number(status),
        roomFilter,
      )
      const detailed = await Promise.all(result.items.map(async (summary) => {
        const turnover = await getTurnover(summary.id)
        const [room, cleaningPage, inspectionPage, workOrderPage, releaseEligibility] = await Promise.all([
          getRoom(turnover.roomId),
          listCleaningRecords(turnover.stayId),
          listInspections(turnover.roomId),
          listBlockingWorkOrders(turnover.roomId),
          getRoomReleaseEligibility(turnover.roomId),
        ])
        const cleaning = cleaningPage.items.find((record) => record.taskId === turnover.taskId) ?? null
        const inspection = inspectionPage.items.find(
          (candidate) => candidate.turnoverTaskId === turnover.id,
        ) ?? null
        const followupTask = inspection?.status === 2
          && inspection.failureReason === 0
          && inspection.followupTaskId != null
          ? await getHousekeepingTask(inspection.followupTaskId)
          : null
        return {
          turnover,
          room,
          cleaning,
          inspection,
          blockingOrders: workOrderPage.items.filter((order) => order.blocksRoomRelease),
          followupTask,
          releaseEligibility,
        }
      }))
      setRows(detailed)
      setTotal(result.total)
      setHasNext(result.hasNext)
      if (roomFilter != null && status === '' && result.total === 0) {
        const [room, workOrders, eligibility] = await Promise.all([
          getRoom(roomFilter),
          listBlockingWorkOrders(roomFilter),
          getRoomReleaseEligibility(roomFilter),
        ])
        setStandaloneRoom(room)
        setStandaloneBlockers(workOrders.items.filter((order) => order.blocksRoomRelease))
        setStandaloneRelease(eligibility)
      } else {
        setStandaloneRoom(null)
        setStandaloneBlockers([])
        setStandaloneRelease(null)
      }
    } catch (cause) {
      setError(message(cause, locale))
    } finally {
      setLoading(false)
    }
  }, [page, roomFilter, status, locale])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function run(id: number, action: () => Promise<unknown>, success: string) {
    setBusyId(id)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
      await load()
    } catch (cause) {
      await load()
      setError(message(cause, locale))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">{i18next.t('decor.housekeeping', { ns: 'common', lng: locale })}</p>
          <h2>{l("copy.housekeeping.and.room.release")}</h2>
          <p>{l("copy.turnoverWorkflowExplanation")}</p>
        </div>
        <span className="count-pill">{total} {l("copy.items")}</span>
      </div>

      <div className="filter-bar">
        <label>
          {l("copy.turnover.status")}
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">{l("copy.all")}</option>
            <option value="0">{l("copy.unclaimed")}</option>
            <option value="1">{l("copy.cleaning")}</option>
            <option value="2">{l("copy.cleaning.complete")}</option>
          </select>
        </label>
        {roomFilter != null && <span className="filter-note">{l("copy.showing.room")}{roomFilter}</span>}
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{notice}</p>}
      {loading && rows.length === 0 && <p className="state-card">{l("copy.loading.housekeeping.tasks")}</p>}
      {!loading && rows.length === 0 && <p className="empty-state">{l("copy.no.turnover.tasks.match.these.filters")}</p>}

      {standaloneRoom && !loading && <section className="panel">
        <div className="panel-heading">
          <div><h3>{l("copy.room")} {standaloneRoom.roomNumber} · {l("copy.release.after.maintenance")}</h3><p>{l("copy.manualReleaseEligibility")}</p></div>
          <span className={`room-status room-${standaloneRoom.status}`}>{roomStatus(standaloneRoom.status, locale)}</span>
        </div>
        {standaloneBlockers.length > 0 && <div className="blocker-box">
          <strong>{l("copy.blocking.work.orders.remain")}</strong>
          {standaloneBlockers.map((order) => <p key={order.id}><Link to={`/work-orders/${order.id}`}>{i18next.t('label.workOrder', { ns: 'common', lng: locale })} #{order.id} · {order.damageType}</Link></p>)}
        </div>}
        {standaloneRoom.status === 3 && standaloneRelease && !standaloneRelease.allowed &&
          <p className="warning-banner">{l("copy.room.cannot.be.released")}{releaseReason(standaloneRelease.reason, locale)}</p>}
        {standaloneRoom.status === 3 && standaloneRelease?.allowed && <ActionConfirm
          label={l("copy.release.room.manually")}
          message={l("copy.ask.the.server.to.recheck.all.conditions.and.release.this.room")}
          disabled={busyId === -standaloneRoom.id}
          onConfirm={() => void run(
            -standaloneRoom.id,
            () => releaseRoom(standaloneRoom.id),
            i18next.t('housekeeping.releaseStandalone', { ns: 'common', lng: locale, room: standaloneRoom.roomNumber }),
          )}
        />}
        <div className="room-board-links"><Link to={`/rooms?roomId=${standaloneRoom.id}`}>{l("copy.back.to.room.board")}</Link><Link to={`/work-orders?roomId=${standaloneRoom.id}`}>{l("copy.view.room.work.orders")}</Link></div>
      </section>}

      <div className="housekeeping-grid">
        {rows.map((row) => (
          <TurnoverCard
            key={row.turnover.id}
            row={row}
            busy={busyId === row.turnover.id}
            note={notes[row.turnover.id] ?? ''}
            failureReason={failureReasons[row.turnover.id] ?? 'CLEANING_INCOMPLETE'}
            onNote={(value) => setNotes((current) => ({ ...current, [row.turnover.id]: value }))}
            onFailureReason={(value) => setFailureReasons((current) => ({
              ...current,
              [row.turnover.id]: value,
            }))}
            onAccept={() => run(
              row.turnover.id,
              () => acceptTurnover(row.turnover.id),
              i18next.t('housekeeping.claimed', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onComplete={() => run(
              row.turnover.id,
              () => completeTurnover(row.turnover.id, notes[row.turnover.id] ?? ''),
              i18next.t('housekeeping.cleaned', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onPass={() => run(
              row.turnover.id,
              () => decideInspection(row.inspection!.id, true, null, notes[row.turnover.id] ?? ''),
              i18next.t('housekeeping.inspectionPassed', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onFail={() => run(
              row.turnover.id,
              () => decideInspection(
                row.inspection!.id,
                false,
                failureReasons[row.turnover.id] ?? 'CLEANING_INCOMPLETE',
                notes[row.turnover.id] ?? '',
              ),
              i18next.t('housekeeping.inspectionFailed', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onRelease={() => run(
              row.turnover.id,
              () => releaseRoom(row.room.id),
              i18next.t('housekeeping.released', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onClaimRework={() => run(
              row.turnover.id,
              () => claimHousekeepingTask(row.inspection!.followupTaskId!),
              i18next.t('housekeeping.reworkClaimed', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onAcknowledgeRework={() => run(
              row.turnover.id,
              () => acknowledgeHousekeepingTask(row.inspection!.followupTaskId!),
              i18next.t('housekeeping.reworkStarted', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
            onCompleteRework={() => run(
              row.turnover.id,
              () => completeReworkCleaning(
                row.inspection!.followupTaskId!,
                notes[row.turnover.id] ?? '',
              ),
              i18next.t('housekeeping.reworkCompleted', { ns: 'common', lng: locale, room: row.room.roomNumber }),
            )}
          />
        ))}
      </div>

      <div className="pagination-controls">
        <button disabled={page === 1 || loading} onClick={() => setPage((value) => value - 1)}>{l("copy.previous")}</button>
        <span>{i18next.t('list.pageOnly', { ns: 'common', lng: locale, page })}</span>
        <button disabled={!hasNext || loading} onClick={() => setPage((value) => value + 1)}>{l("copy.next")}</button>
      </div>
    </section>
  )
}

interface CardProps {
  row: HousekeepingRow
  busy: boolean
  note: string
  failureReason: string
  onNote: (value: string) => void
  onFailureReason: (value: string) => void
  onAccept: () => void
  onComplete: () => void
  onPass: () => void
  onFail: () => void
  onRelease: () => void
  onClaimRework: () => void
  onAcknowledgeRework: () => void
  onCompleteRework: () => void
}

function TurnoverCard(props: CardProps) {
  const { locale } = useLocale()
  const l = (value: string) => i18next.t(value, { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  const { row } = props
  const { turnover, room, cleaning, inspection, blockingOrders } = row
  const canAttemptRelease = room.status === 3 && row.releaseEligibility?.allowed === true
  const blocker = row.releaseEligibility?.reason ? releaseReason(row.releaseEligibility.reason, locale) : releaseBlocker(row, locale)
  const currentUserId = readSession()?.user.id
  const currentFollowupAssignment = row.followupTask?.assignments.find(
    (assignment) => assignment.isCurrent === 1,
  )

  return (
    <article className="housekeeping-card">
      <div className="housekeeping-card-heading">
        <div>
          <p className="kicker">{i18next.t('label.room', { ns: 'common', lng: locale })} {room.roomNumber}</p>
          <h3>{room.floor} {l("copy.floor")} · {room.roomTypeName || l("copy.guest.room")}</h3>
          <p>{l("copy.from")} <Link to={`/stays/${turnover.stayId}`}>{i18next.t('label.stay', { ns: 'common', lng: locale })} #{turnover.stayId}</Link> {l("copy.checkout.turnover")}</p>
        </div>
        <span className={`room-status room-${room.status}`}>{roomStatus(room.status, locale)}</span>
      </div>

      <div className="housekeeping-progress" aria-label={l("copy.housekeeping.progress")}>
        <Progress label={l("copy.turnover")} value={turnoverStatus(turnover.status, locale)} done={turnover.status === 2} />
        <Progress label={l("copy.cleaning.action")} value={l(cleaning ? "copy.completed" : turnover.status === 1 ? "copy.in.progress" : "copy.pending")} done={cleaning != null} />
        <Progress label={l("copy.inspection")} value={inspectionStatus(inspection?.status, locale)} done={inspection?.status === 1} />
        <Progress label={l("copy.release")} value={l(room.status === 1 ? "copy.released" : "copy.not.released")} done={room.status === 1} />
      </div>

      <dl className="detail-list compact">
        <div><dt>{l("copy.created")}</dt><dd>{dateTime(turnover.createTime, locale)}</dd></div>
        <div><dt>{l("copy.current.assignee")}</dt><dd>{turnover.acceptedBy ? `${l("copy.employee")}${turnover.acceptedBy}` : l("copy.not.yet.claimed")}</dd></div>
        <div><dt>{l("copy.cleaning.record")}</dt><dd>{cleaning ? `${dateTime(cleaning.completedTime, locale)} ${l("copy.complete.action")}` : l("copy.not.recorded")}</dd></div>
        <div><dt>{l("copy.inspection.result")}</dt><dd>{inspectionStatus(inspection?.status, locale)}</dd></div>
      </dl>

      {blockingOrders.length > 0 && (
        <div className="blocker-box">
          <strong>{l("copy.work.orders.blocking.release")}</strong>
          {blockingOrders.map((order) => (
            <p key={order.id}>{order.damageType}: {order.description} ({i18next.t('label.workOrder', { ns: 'common', lng: locale })} #{order.id})</p>
          ))}
        </div>
      )}

      {inspection?.status === 2 && (
        <div className="blocker-box">
          <strong>{l("copy.inspection.failed")}{failureReasonLabel(inspection.failureReason, locale)}</strong>
          <p>{inspection.notes || l("copy.the.server.created.a.follow.up.task")} {inspection.followupTaskId ? `Task #${inspection.followupTaskId}` : ''}</p>
        </div>
      )}

      {inspection?.status === 2 && inspection.failureReason === 0 && row.followupTask && (
        <div className="action-panel rework-panel">
          <div>
            <strong>{l("copy.cleaning.rework.task")}{row.followupTask.task.id}</strong>
            <p>{reworkStatus(row.followupTask.task.status, locale, currentFollowupAssignment?.status)}</p>
          </div>
          {!currentFollowupAssignment && (
            <button className="primary-button" disabled={props.busy} onClick={props.onClaimRework}>{l("copy.claim.rework.task")}</button>
          )}
          {currentFollowupAssignment != null
            && currentFollowupAssignment.assigneeUserId === currentUserId
            && currentFollowupAssignment.status === 0 && (
            <button className="primary-button" disabled={props.busy} onClick={props.onAcknowledgeRework}>{l("copy.start.rework")}</button>
          )}
          {currentFollowupAssignment != null
            && currentFollowupAssignment.assigneeUserId === currentUserId
            && currentFollowupAssignment.status === 1 && (
            <ActionConfirm
              label={l("copy.complete.rework.and.request.inspection")}
              message={l("copy.confirm.rework.is.complete.and.create.another.inspection")}
              disabled={props.busy}
              onConfirm={props.onCompleteRework}
            />
          )}
          {currentFollowupAssignment && currentFollowupAssignment.assigneeUserId !== currentUserId && (
            <span className="status-badge">{i18next.t('housekeeping.assignedEmployee', { ns: 'common', lng: locale, id: currentFollowupAssignment.assigneeUserId })}</span>
          )}
        </div>
      )}

      {room.status !== 1 && blocker && <p className="warning-banner">{l("copy.room.cannot.be.released")}{blocker}</p>}

      {turnover.status < 2 && (
        <label>
          {l("copy.cleaning.notes")}
          <textarea value={props.note} onChange={(event) => props.onNote(event.target.value)} maxLength={500} />
        </label>
      )}

      {turnover.status === 0 && (
        <button className="primary-button" disabled={props.busy} onClick={props.onAccept}>{l("copy.claim.and.start.cleaning")}</button>
      )}

      {turnover.status === 1 && (
        <ActionConfirm
          label={l("copy.complete.cleaning.and.request.inspection")}
          message={l("copy.confirm.cleaning.is.complete.and.submit.the.room.for.inspection")}
          disabled={props.busy}
          onConfirm={props.onComplete}
        />
      )}

      {turnover.status === 2 && inspection?.status === 0 && (
        <div className="inspection-actions">
          <label>
            {l("copy.failure.reason")}
            <select value={props.failureReason} onChange={(event) => props.onFailureReason(event.target.value)}>
              <option value="CLEANING_INCOMPLETE">{l("copy.cleaning.incomplete")}</option>
              <option value="FACILITY_DAMAGE">{l("copy.facility.damage")}</option>
              <option value="STRUCTURAL_DAMAGE">{l("copy.structural.damage")}</option>
            </select>
          </label>
          <label>
            {l("copy.inspection.notes")}
            <textarea value={props.note} onChange={(event) => props.onNote(event.target.value)} maxLength={500} />
          </label>
          <div className="actions">
            <ActionConfirm
              label={l("copy.pass.inspection")}
              message={l("copy.confirm.this.room.passed.housekeeping.inspection")}
              disabled={props.busy}
              onConfirm={props.onPass}
            />
            <ActionConfirm
              label={l("copy.fail.inspection")}
              message={l("copy.mark.inspection.failed.and.create.a.follow.up.task")}
              tone="danger"
              disabled={props.busy || props.note.trim() === ''}
              onConfirm={props.onFail}
            />
          </div>
          {props.note.trim() === '' && <p className="warning-banner">{l("copy.describe.the.issue.and.rework.needed.before.failing.inspection")}</p>}
        </div>
      )}

      {canAttemptRelease && (
        <ActionConfirm
          label={l("copy.release.room.manually")}
          message={l("copy.ask.the.server.to.recheck.all.conditions.and.release.this.room")}
          disabled={props.busy}
          onConfirm={props.onRelease}
        />
      )}
    </article>
  )
}

interface ActionConfirmProps {
  label: string
  message: string
  onConfirm: () => void
  disabled: boolean
  tone?: 'primary' | 'danger'
}

function ActionConfirm({ label, message, onConfirm, disabled, tone = 'primary' }: ActionConfirmProps) {
  const { locale } = useLocale()
  const l = (value: string) => i18next.t(value, { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  return (
    <details className={`action-confirm ${disabled ? 'disabled' : ''}`}>
      <summary className={tone === 'danger' ? 'danger-button' : 'primary-button'}>{label}</summary>
      <div className="inline-confirm" role="alert">
        <p>{message}</p>
        <button className={tone === 'danger' ? 'danger-button' : 'primary-button'} disabled={disabled} onClick={onConfirm}>
          {l("copy.confirm")}
        </button>
      </div>
    </details>
  )
}

function Progress({ label, value, done }: { label: string; value: string; done: boolean }) {
  return <div className={done ? 'done' : ''}><span>{label}</span><strong>{value}</strong></div>
}

function reworkStatus(taskStatus: number, locale: Locale, assignmentStatus?: number) {
  const l = (key: string) => i18next.t(key, { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  if (taskStatus === 2) return l("copy.rework.completed.waiting.for.another.inspection")
  if (assignmentStatus === 0) return l("copy.claimed.the.employee.must.explicitly.start.the.task")
  if (assignmentStatus === 1) return l("copy.rework.in.progress.completing.it.will.create.another.inspection")
  return l("copy.unclaimed.claiming.does.not.automatically.start.the.task")
}

function releaseBlocker(row: HousekeepingRow, locale: Locale) {
  const l = (value: string) => i18next.t(value, { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  if (row.room.status === 1) return null
  if (row.room.status !== 3) return `${l("copy.room.status")} ${roomStatus(row.room.status, locale)}`
  if (row.turnover.status !== 2) return l("copy.turnover.cleaning.is.incomplete")
  if (!row.inspection) return l("copy.no.inspection.record.was.created.after.cleaning")
  if (row.inspection.status === 0) return l("copy.waiting.for.housekeeping.inspection")
  if (row.inspection.status === 2) return l("housekeeping.failedInspectionGuidance")
  if (row.blockingOrders.length > 0) return l("copy.an.open.work.order.blocks.room.release")
  return null
}

function releaseReason(reason: string | null, locale: Locale) {
  const messages: Record<string, string> = {
    'Room must be in MAINTENANCE before release': 'housekeeping.releaseStatusBlocker',
    'An active stay or reservation still uses this room': 'copy.an.active.stay.or.booking.still.uses.this.room',
    'Complete or cancel the blocking WorkOrder first': 'copy.complete.or.cancel.the.blocking.work.order.first',
    'Complete the open repair before release': 'copy.complete.the.open.repair.first',
    'Complete cleaning and inspection before release': 'copy.complete.the.latest.turnover.cleaning.and.inspection.first',
    'The latest inspection must pass before release': 'copy.the.latest.inspection.failed.complete.rework.and.inspect.again',
  }
  const key = reason ? messages[reason] : 'copy.release.conditions.are.not.met.refresh.and.review.housekeeping'
  return key ? i18next.t(key, { ns: 'features.housekeeping.housekeeping_copy', lng: locale }) : reason
}

function turnoverStatus(status: number, locale: Locale) {
  const key = ({ 0: 'copy.unclaimed', 1: 'copy.cleaning', 2: 'copy.cleaning.complete', 3: 'copy.cancelled', 4: 'copy.blocked' } as Record<number, string>)[status]
  return key ? i18next.t(key, { ns: 'features.housekeeping.housekeeping_copy', lng: locale }) : `${i18next.t('copy.status', { ns: 'features.housekeeping.housekeeping_copy', lng: locale })} ${status}`
}

function inspectionStatus(status: number | undefined, locale: Locale) {
  if (status == null) return i18next.t('copy.waiting.for.cleaning', { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  const key = ({ 0: 'copy.pending.inspection', 1: 'copy.passed', 2: 'copy.failed' } as Record<number, string>)[status]
  return key ? i18next.t(key, { ns: 'features.housekeeping.housekeeping_copy', lng: locale }) : `${i18next.t('copy.status', { ns: 'features.housekeeping.housekeeping_copy', lng: locale })} ${status}`
}

function roomStatus(status: number, locale: Locale) {
  return roomStatusLabel(status, locale)
}

function failureReasonLabel(reason: number | null, locale: Locale) {
  if (reason == null) return i18next.t('copy.no.reason.recorded', { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  const key = ({ 0: 'copy.cleaning.incomplete', 1: 'copy.facility.damage', 2: 'copy.structural.damage' } as Record<number, string>)[reason]
  return key ? i18next.t(key, { ns: 'features.housekeeping.housekeeping_copy', lng: locale }) : `${i18next.t('copy.reason', { ns: 'features.housekeeping.housekeeping_copy', lng: locale })} ${reason}`
}

function message(cause: unknown, locale: 'zh-CN' | 'en') {
  const l = (value: string) => i18next.t(value, { ns: 'features.housekeeping.housekeeping_copy', lng: locale })
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `${l("copy.another.employee.just.changed.this.task")}${cause.message}`
    if (cause.status === 403) return l("copy.you.are.not.authorized.for.this.housekeeping.action")
    if (cause.status === 404) return l("copy.the.housekeeping.task.or.related.record.was.not.found")
  }
  return cause instanceof Error ? cause.message : l("copy.request.failed")
}

