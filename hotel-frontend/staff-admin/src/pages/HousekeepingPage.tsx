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
import { housekeepingText } from '../features/housekeeping/housekeeping-copy'
import { readLocale } from '../i18n/locale'

const PAGE_SIZE = 10

export function HousekeepingPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => housekeepingText(locale, value), [locale])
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
          <p className="kicker">HOUSEKEEPING</p>
          <h2>{l('客房清洁与放房')}</h2>
          <p>{l('从退房周转到清洁、检查及人工放房；检查通过也不会自动改变房态。')}</p>
        </div>
        <span className="count-pill">{total} {l('条')}</span>
      </div>

      <div className="filter-bar">
        <label>
          {l('周转状态')}
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">{l('全部')}</option>
            <option value="0">{l('待认领')}</option>
            <option value="1">{l('清洁中')}</option>
            <option value="2">{l('清洁完成')}</option>
          </select>
        </label>
        {roomFilter != null && <span className="filter-note">{l('当前仅显示 Room #')}{roomFilter}</span>}
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{notice}</p>}
      {loading && rows.length === 0 && <p className="state-card">{l('正在读取房务任务…')}</p>}
      {!loading && rows.length === 0 && <p className="empty-state">{l('当前没有符合条件的周转任务。')}</p>}

      {standaloneRoom && !loading && <section className="panel">
        <div className="panel-heading">
          <div><h3>{l('房间')} {standaloneRoom.roomNumber} · {l('维修后放房')}</h3><p>{l('此房间没有退房周转任务。放房时后端仍会重新核对入住、维修、工单及检查条件。')}</p></div>
          <span className={`room-status room-${standaloneRoom.status}`}>{roomStatus(standaloneRoom.status)}</span>
        </div>
        {standaloneBlockers.length > 0 && <div className="blocker-box">
          <strong>{l('仍有阻断放房的工单')}</strong>
          {standaloneBlockers.map((order) => <p key={order.id}><Link to={`/work-orders/${order.id}`}>WorkOrder #{order.id} · {order.damageType}</Link></p>)}
        </div>}
        {standaloneRoom.status === 3 && standaloneRelease && !standaloneRelease.allowed &&
          <p className="warning-banner">{l('当前不能放房：')}{releaseReason(standaloneRelease.reason)}</p>}
        {standaloneRoom.status === 3 && standaloneRelease?.allowed && <ActionConfirm
          label={l('人工确认放房')}
          message={l('确认请求后端重新检查全部放房条件并人工放房？')}
          disabled={busyId === -standaloneRoom.id}
          onConfirm={() => void run(-standaloneRoom.id, () => releaseRoom(standaloneRoom.id), locale === 'en'
            ? `Room ${standaloneRoom.roomNumber} passed server checks and is now available.`
            : `房间 ${standaloneRoom.roomNumber} 已通过后端校验并释放为 AVAILABLE.`)}
        />}
        <div className="room-board-links"><Link to={`/rooms?roomId=${standaloneRoom.id}`}>{l('返回 Room Board')}</Link><Link to={`/work-orders?roomId=${standaloneRoom.id}`}>{l('查看该房间工单')}</Link></div>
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
              locale === 'en' ? `Room ${row.room.roomNumber} claimed; cleaning is in progress.` : `房间 ${row.room.roomNumber} 已认领，清洁状态进入处理中。`,
            )}
            onComplete={() => run(
              row.turnover.id,
              () => completeTurnover(row.turnover.id, notes[row.turnover.id] ?? ''),
              locale === 'en' ? `Room ${row.room.roomNumber} cleaned; inspection is pending.` : `房间 ${row.room.roomNumber} 清洁完成，已产生待检查记录。`,
            )}
            onPass={() => run(
              row.turnover.id,
              () => decideInspection(row.inspection!.id, true, null, notes[row.turnover.id] ?? ''),
              locale === 'en' ? `Room ${row.room.roomNumber} passed inspection; manual release is still required.` : `房间 ${row.room.roomNumber} 已通过检查，仍需人工放房。`,
            )}
            onFail={() => run(
              row.turnover.id,
              () => decideInspection(
                row.inspection!.id,
                false,
                failureReasons[row.turnover.id] ?? 'CLEANING_INCOMPLETE',
                notes[row.turnover.id] ?? '',
              ),
              locale === 'en' ? `Room ${row.room.roomNumber} failed inspection; a follow-up task was created.` : `房间 ${row.room.roomNumber} 检查未通过，后续任务已由后端创建。`,
            )}
            onRelease={() => run(
              row.turnover.id,
              () => releaseRoom(row.room.id),
              locale === 'en' ? `Room ${row.room.roomNumber} passed all checks and was released.` : `房间 ${row.room.roomNumber} 已通过全部 gate 并人工释放为 AVAILABLE。`,
            )}
            onClaimRework={() => run(
              row.turnover.id,
              () => claimHousekeepingTask(row.inspection!.followupTaskId!),
              locale === 'en' ? `Room ${row.room.roomNumber} rework claimed; the task awaits acceptance.` : `房间 ${row.room.roomNumber} 的返工任务已认领，Todo 保持待确认。`,
            )}
            onAcknowledgeRework={() => run(
              row.turnover.id,
              () => acknowledgeHousekeepingTask(row.inspection!.followupTaskId!),
              locale === 'en' ? `Room ${row.room.roomNumber} rework started.` : `房间 ${row.room.roomNumber} 的返工任务已开始。`,
            )}
            onCompleteRework={() => run(
              row.turnover.id,
              () => completeReworkCleaning(
                row.inspection!.followupTaskId!,
                notes[row.turnover.id] ?? '',
              ),
              locale === 'en' ? `Room ${row.room.roomNumber} rework completed; another inspection is pending.` : `房间 ${row.room.roomNumber} 返工完成，已生成新的待检查记录。`,
            )}
          />
        ))}
      </div>

      <div className="pagination-controls">
        <button disabled={page === 1 || loading} onClick={() => setPage((value) => value - 1)}>{l('上一页')}</button>
        <span>{locale === 'en' ? `Page ${page}` : `第 ${page} 页`}</span>
        <button disabled={!hasNext || loading} onClick={() => setPage((value) => value + 1)}>{l('下一页')}</button>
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
  const l = (value: string) => housekeepingText(locale, value)
  const { row } = props
  const { turnover, room, cleaning, inspection, blockingOrders } = row
  const canAttemptRelease = room.status === 3 && row.releaseEligibility?.allowed === true
  const blocker = row.releaseEligibility?.reason ? releaseReason(row.releaseEligibility.reason) : releaseBlocker(row)
  const currentUserId = readSession()?.user.id
  const currentFollowupAssignment = row.followupTask?.assignments.find(
    (assignment) => assignment.isCurrent === 1,
  )

  return (
    <article className="housekeeping-card">
      <div className="housekeeping-card-heading">
        <div>
          <p className="kicker">ROOM {room.roomNumber}</p>
          <h3>{room.floor} {l('层')} · {room.roomTypeName || l('客房')}</h3>
          <p>{l('来自')} <Link to={`/stays/${turnover.stayId}`}>Stay #{turnover.stayId}</Link> {l('的退房周转')}</p>
        </div>
        <span className={`room-status room-${room.status}`}>{roomStatus(room.status)}</span>
      </div>

      <div className="housekeeping-progress" aria-label={l('房务进度')}>
        <Progress label={l('周转')} value={turnoverStatus(turnover.status)} done={turnover.status === 2} />
        <Progress label={l('清洁')} value={l(cleaning ? '已完成' : turnover.status === 1 ? '进行中' : '待处理')} done={cleaning != null} />
        <Progress label={l('检查')} value={inspectionStatus(inspection?.status)} done={inspection?.status === 1} />
        <Progress label={l('放房')} value={l(room.status === 1 ? '已放房' : '未放房')} done={room.status === 1} />
      </div>

      <dl className="detail-list compact">
        <div><dt>{l('创建时间')}</dt><dd>{dateTime(turnover.createTime, locale)}</dd></div>
        <div><dt>{l('当前负责人')}</dt><dd>{turnover.acceptedBy ? `${l('员工 #')}${turnover.acceptedBy}` : l('尚未认领')}</dd></div>
        <div><dt>{l('清洁记录')}</dt><dd>{cleaning ? `${dateTime(cleaning.completedTime, locale)} ${l('完成')}` : l('尚未产生')}</dd></div>
        <div><dt>{l('检查结果')}</dt><dd>{inspectionStatus(inspection?.status)}</dd></div>
      </dl>

      {blockingOrders.length > 0 && (
        <div className="blocker-box">
          <strong>{l('阻止放房的维修单')}</strong>
          {blockingOrders.map((order) => (
            <p key={order.id}>{order.damageType}：{order.description}（WorkOrder #{order.id}）</p>
          ))}
        </div>
      )}

      {inspection?.status === 2 && (
        <div className="blocker-box">
          <strong>{l('检查未通过：')}{failureReasonLabel(inspection.failureReason)}</strong>
          <p>{inspection.notes || l('后端已创建后续处理任务。')} {inspection.followupTaskId ? `Task #${inspection.followupTaskId}` : ''}</p>
        </div>
      )}

      {inspection?.status === 2 && inspection.failureReason === 0 && row.followupTask && (
        <div className="action-panel rework-panel">
          <div>
            <strong>{l('清洁返工 Task #')}{row.followupTask.task.id}</strong>
            <p>{reworkStatus(row.followupTask.task.status, currentFollowupAssignment?.status)}</p>
          </div>
          {!currentFollowupAssignment && (
            <button className="primary-button" disabled={props.busy} onClick={props.onClaimRework}>{l('认领返工任务')}</button>
          )}
          {currentFollowupAssignment != null
            && currentFollowupAssignment.assigneeUserId === currentUserId
            && currentFollowupAssignment.status === 0 && (
            <button className="primary-button" disabled={props.busy} onClick={props.onAcknowledgeRework}>{l('确认开始返工')}</button>
          )}
          {currentFollowupAssignment != null
            && currentFollowupAssignment.assigneeUserId === currentUserId
            && currentFollowupAssignment.status === 1 && (
            <ActionConfirm
              label={l('完成返工并重新送检')}
              message={l('确认返工清洁已经完成并生成新的检查？')}
              disabled={props.busy}
              onConfirm={props.onCompleteRework}
            />
          )}
          {currentFollowupAssignment && currentFollowupAssignment.assigneeUserId !== currentUserId && (
            <span className="status-badge">{l('已由员工 #')}{currentFollowupAssignment.assigneeUserId} {l('负责')}</span>
          )}
        </div>
      )}

      {room.status !== 1 && blocker && <p className="warning-banner">{l('当前不能放房：')}{blocker}</p>}

      {turnover.status < 2 && (
        <label>
          {l('清洁备注')}
          <textarea value={props.note} onChange={(event) => props.onNote(event.target.value)} maxLength={500} />
        </label>
      )}

      {turnover.status === 0 && (
        <button className="primary-button" disabled={props.busy} onClick={props.onAccept}>{l('认领并开始清洁')}</button>
      )}

      {turnover.status === 1 && (
        <ActionConfirm
          label={l('完成清洁并送检')}
          message={l('确认客房清洁已经完成并送交检查？')}
          disabled={props.busy}
          onConfirm={props.onComplete}
        />
      )}

      {turnover.status === 2 && inspection?.status === 0 && (
        <div className="inspection-actions">
          <label>
            {l('未通过原因')}
            <select value={props.failureReason} onChange={(event) => props.onFailureReason(event.target.value)}>
              <option value="CLEANING_INCOMPLETE">{l('清洁不完整')}</option>
              <option value="FACILITY_DAMAGE">{l('设施损坏')}</option>
              <option value="STRUCTURAL_DAMAGE">{l('结构性损坏')}</option>
            </select>
          </label>
          <label>
            {l('检查备注')}
            <textarea value={props.note} onChange={(event) => props.onNote(event.target.value)} maxLength={500} />
          </label>
          <div className="actions">
            <ActionConfirm
              label={l('检查通过')}
              message={l('确认该客房已经通过房务检查？')}
              disabled={props.busy}
              onConfirm={props.onPass}
            />
            <ActionConfirm
              label={l('检查不通过')}
              message={l('确认检查不通过并创建后续处理任务？')}
              tone="danger"
              disabled={props.busy || props.note.trim() === ''}
              onConfirm={props.onFail}
            />
          </div>
          {props.note.trim() === '' && <p className="warning-banner">{l('检查不通过前，请填写具体问题和返工说明。')}</p>}
        </div>
      )}

      {canAttemptRelease && (
        <ActionConfirm
          label={l('人工确认放房')}
          message={l('确认请求后端重新检查全部放房条件并人工放房？')}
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
  const l = (value: string) => housekeepingText(locale, value)
  return (
    <details className={`action-confirm ${disabled ? 'disabled' : ''}`}>
      <summary className={tone === 'danger' ? 'danger-button' : 'primary-button'}>{label}</summary>
      <div className="inline-confirm" role="alert">
        <p>{message}</p>
        <button className={tone === 'danger' ? 'danger-button' : 'primary-button'} disabled={disabled} onClick={onConfirm}>
          {l('确认执行')}
        </button>
      </div>
    </details>
  )
}

function Progress({ label, value, done }: { label: string; value: string; done: boolean }) {
  return <div className={done ? 'done' : ''}><span>{label}</span><strong>{value}</strong></div>
}

function reworkStatus(taskStatus: number, assignmentStatus?: number) {
  const l = (value: string) => housekeepingText(readLocale(), value)
  if (taskStatus === 2) return l('返工已完成，等待新的检查结果。')
  if (assignmentStatus === 0) return l('已认领，员工需明确确认开始。')
  if (assignmentStatus === 1) return l('返工进行中，完成后将自动生成新的检查。')
  return l('待认领；认领不会自动开始 Todo。')
}

function releaseBlocker(row: HousekeepingRow) {
  const l = (value: string) => housekeepingText(readLocale(), value)
  if (row.room.status === 1) return null
  if (row.room.status !== 3) return `${l('房态为')} ${roomStatus(row.room.status)}`
  if (row.turnover.status !== 2) return l('周转清洁尚未完成')
  if (!row.inspection) return l('清洁完成后尚未生成检查记录')
  if (row.inspection.status === 0) return l('等待房务检查')
  if (row.inspection.status === 2) return l('最近一次检查未通过，需要完成后续任务并重新检查')
  if (row.blockingOrders.length > 0) return l('存在未完成且阻止放房的 WorkOrder')
  return null
}

function releaseReason(reason: string | null) {
  const messages: Record<string, string> = {
    'Room must be in MAINTENANCE before release': '当前房态不可人工放房；若房间正在入住，请先按正式流程退房。',
    'An active stay or reservation still uses this room': '房间仍关联有效住宿或预订，请先处理相应业务。',
    'Complete or cancel the blocking WorkOrder first': '存在阻断放房的维修工单，请先完成或合法取消。',
    'Complete the open repair before release': '仍有未完成的维修，请先处理。',
    'Complete cleaning and inspection before release': '该房间仍有尚未完成的周转清洁或检查，请先处理最新任务。',
    'The latest inspection must pass before release': '最近一次检查未通过，请完成返工并重新检查。',
  }
  const translated = reason ? messages[reason] ?? reason : '放房条件尚未满足，请刷新并核对房务状态。'
  return housekeepingText(readLocale(), translated)
}

function turnoverStatus(status: number) {
  const value = ({ 0: '待认领', 1: '清洁中', 2: '清洁完成', 3: '已取消', 4: '已阻塞' } as Record<number, string>)[status]
  return value ? housekeepingText(readLocale(), value) : `${housekeepingText(readLocale(), '状态')} ${status}`
}

function inspectionStatus(status?: number) {
  if (status == null) return housekeepingText(readLocale(), '等待清洁完成')
  const value = ({ 0: '待检查', 1: '已通过', 2: '未通过' } as Record<number, string>)[status]
  return value ? housekeepingText(readLocale(), value) : `${housekeepingText(readLocale(), '状态')} ${status}`
}

function roomStatus(status: number) {
  const labels = readLocale() === 'en'
    ? { 0: 'Disabled', 1: 'Available', 2: 'Booked', 3: 'Maintenance', 4: 'Occupied' }
    : { 0: '停用', 1: '可售', 2: '已预订', 3: '维修中', 4: '已入住' }
  return (labels as Record<number, string>)[status] || `${housekeepingText(readLocale(), '状态')} ${status}`
}

function failureReasonLabel(reason: number | null) {
  if (reason == null) return housekeepingText(readLocale(), '未记录原因')
  const value = ({ 0: '清洁不完整', 1: '设施损坏', 2: '结构性损坏' } as Record<number, string>)[reason]
  return value ? housekeepingText(readLocale(), value) : `${housekeepingText(readLocale(), '原因')} ${reason}`
}

function message(cause: unknown, locale: 'zh-CN' | 'en') {
  const l = (value: string) => housekeepingText(locale, value)
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `${l('任务状态刚刚被其他员工更新：')}${cause.message}`
    if (cause.status === 403) return l('你没有执行该房务操作的权限。')
    if (cause.status === 404) return l('房务任务或关联资源不存在。')
  }
  return cause instanceof Error ? cause.message : l('请求失败')
}

