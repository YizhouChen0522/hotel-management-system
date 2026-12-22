import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { AssigneeSelector } from '../features/task-inbox/AssigneeSelector'
import { dateTime } from '../features/reservation/format'
import {
  acceptWorkOrder, assignWorkOrder, cancelWorkOrder, claimWorkOrder, completeWorkOrder,
  getMyWorkOrderTodos, getWorkOrder, getWorkOrderBoardItem, getWorkOrderTask, updateWorkOrderTodo,
} from '../features/work-order/work-order-api'
import { roomStatus, taskRecordType, taskStatus, workOrderPriority, workOrderStatus } from '../features/work-order/work-order-labels'
import { ApiError } from '../lib/api/client'
import type { WorkOrder, WorkOrderBoardItem, WorkOrderTaskView, WorkOrderTodo } from '../types/work-order'
import { useLocale } from '../i18n/useLocale'
import { useWorkOrderDetailText } from '../features/work-order/detail-messages'

export function WorkOrderDetailPage() {
  const { locale } = useLocale()
  const t = useWorkOrderDetailText()
  const id = Number(useParams().id)
  const { session } = useAuth()
  const manager = session?.roles.some((role) => ['MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role)) || false
  const [order, setOrder] = useState<WorkOrder | null>(null)
  const [task, setTask] = useState<WorkOrderTaskView | null>(null)
  const [boardItem, setBoardItem] = useState<WorkOrderBoardItem | null>(null)
  const [todo, setTodo] = useState<WorkOrderTodo | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [assigneeId, setAssigneeId] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [actualCost, setActualCost] = useState('')

  const refresh = useCallback(() => {
    setLoading(true)
    setReload((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!Number.isInteger(id) || id < 1) {
      return
    }
    const controller = new AbortController()
    Promise.all([
      getWorkOrder(id, controller.signal),
      getWorkOrderTask(id, controller.signal),
      getWorkOrderBoardItem(id, controller.signal),
      getMyWorkOrderTodos(controller.signal),
    ]).then(([workOrder, taskView, item, todos]) => {
      if (controller.signal.aborted) return
      setOrder(workOrder)
      setTask(taskView)
      setBoardItem(item)
      setTodo(todos.items.find((item) => item.taskId === workOrder.taskId && item.isActive === 1) || null)
      setError('')
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      setOrder(null)
      setTask(null)
      setBoardItem(null)
      setTodo(null)
      setError(cause instanceof ApiError && cause.status === 403
        ? t('noAccess')
        : locale === 'en' && !(cause instanceof ApiError && cause.errorCode)
          ? t('loadFailed') : cause instanceof Error ? cause.message : t('loadFailed'))
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, reload, locale, t])

  async function run(action: () => Promise<unknown>, success: string, confirmation?: string) {
    if (busy || confirmation && !window.confirm(confirmation)) return
    setBusy(true)
    setActionError('')
    try {
      await action()
      setNotice(success)
      refresh()
    } catch (cause) {
      refresh()
      setActionError(locale === 'en' && !(cause instanceof ApiError && cause.errorCode)
        ? t('actionFailed') : cause instanceof Error ? cause.message : t('actionFailed'))
    } finally {
      setBusy(false)
    }
  }

  const activeAssignments = task?.assignments.filter((item) => item.isCurrent === 1) || []
  const mine = activeAssignments.find((item) => item.assigneeUserId === session?.user.id)
  const open = order?.status === 0

  return <section>
    <Link className="back-link" to="/work-orders">← {t('back')}</Link>
    <div className="page-heading">
      <div><p className="kicker">OPERATIONS · MAINTENANCE</p><h2>{t('order')} #{id}</h2><p>{t('intro')}</p></div>
      <button type="button" onClick={refresh}>{t('refresh')}</button>
    </div>
    {!Number.isInteger(id) || id < 1 ? <p className="error-banner">{t('invalid')}</p> : null}
    {loading && Number.isInteger(id) && id > 0 && <p className="notice">{t('loading')}</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {actionError && <p className="error-banner" role="alert">{actionError}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {order && task && <>
      <div className="detail-columns">
        <section className="panel"><div className="panel-heading"><h3>{order.damageType}</h3><strong>{workOrderStatus(order.status, locale)}</strong></div>
          <dl className="detail-list">
            <div><dt>{t('room')}</dt><dd>{boardItem?.roomNumber || `#${order.roomId}`} · {boardItem ? roomStatus(boardItem.roomStatus, locale) : t('roomLoading')}</dd></div>
            <div><dt>{t('priority')}</dt><dd>{workOrderPriority(order.severity, locale)}</dd></div>
            <div><dt>{t('blocks')}</dt><dd>{order.blocksRoomRelease ? t('yesBlocks') : t('no')}</dd></div>
            <div><dt>{t('taskStatus')}</dt><dd>{taskStatus(task.task.status, locale)}</dd></div>
            <div><dt>{t('assignee')}</dt><dd>{boardItem?.assignees || t('unassigned')}</dd></div>
            <div><dt>{t('createdUpdated')}</dt><dd>{dateTime(order.createTime, locale)} / {dateTime(boardItem?.updateTime || order.updateTime, locale)}</dd></div>
            <div><dt>{t('resolvedCancelled')}</dt><dd>{dateTime(order.resolvedTime || order.cancelledTime, locale)}</dd></div>
          </dl>
          <p className="work-order-description">{order.description}</p>
          <div className="room-board-links"><Link to={`/rooms?roomId=${order.roomId}`}>{t('roomBoard')}</Link><Link to={`/work-orders?roomId=${order.roomId}`}>{t('roomOrders')}</Link><Link to={`/tasks?scope=team&type=3&query=${order.taskId}`}>{t('taskInbox')}</Link><Link to={`/housekeeping?roomId=${order.roomId}`}>{t('housekeeping')}</Link></div>
        </section>
        <section className="panel"><h3>{t('actions')}</h3>
          <p>{t('releaseNote')}</p>
          {open && <div className="work-order-actions">
            {task.task.status === 0 && activeAssignments.length === 0 && <button type="button" disabled={busy} onClick={() => void run(() => claimWorkOrder(order.taskId), t('claimed'))}>{t('claim')}</button>}
            {mine?.status === 0 && <button type="button" disabled={busy} onClick={() => void run(() => acceptWorkOrder(order.taskId), t('accepted'))}>{t('accept')}</button>}
            {manager && <div className="work-order-assignment">
              <AssigneeSelector taskId={order.taskId} value={assigneeId} onChange={setAssigneeId} disabled={busy} />
              <button type="button" disabled={busy || assigneeId == null} onClick={() => void run(() => assignWorkOrder(order.taskId, assigneeId!, activeAssignments.length > 0), activeAssignments.length > 0 ? t('reassigned') : t('assigned'))}>{activeAssignments.length > 0 ? t('reassign') : t('assign')}</button>
            </div>}
            <label>{t('note')}<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('notePlaceholder')} /></label>
            {todo?.status === 1 && <button type="button" disabled={busy || !note.trim()} onClick={() => void run(() => updateWorkOrderTodo(todo.id, 'block', note), t('blocked'))}>{t('block')}</button>}
            {todo?.status === 3 && <button type="button" disabled={busy} onClick={() => void run(() => updateWorkOrderTodo(todo.id, 'resume', note), t('resumed'))}>{t('resume')}</button>}
            {mine && todo?.status === 1 && <>
              <label>{t('cost')}<input type="number" min="0" step="0.01" value={actualCost} onChange={(event) => setActualCost(event.target.value)} /></label>
              <button type="button" className="primary-button" disabled={busy} onClick={() => void run(() => completeWorkOrder(order.id, note, actualCost), t('completed'), t('completeConfirm'))}>{t('complete')}</button>
            </>}
            {manager && <button type="button" className="danger-button" disabled={busy} onClick={() => void run(() => cancelWorkOrder(order.id, note), t('cancelled'), t('cancelConfirm'))}>{t('cancel')}</button>}
          </div>}
          {!open && <p className="notice">{t('closed')}</p>}
        </section>
      </div>
      <section className="panel"><h3>{t('history')}</h3>
        {task.records.length === 0 ? <p>{t('noHistory')}</p> : <div className="work-order-records">{task.records.map((record) => <div className="record-row" key={record.id}><span>{dateTime(record.createTime, locale)} · {t('user')} #{record.actorUserId}</span><span>{taskRecordType(record.recordType, locale)}{record.detail ? ` · ${record.detail}` : ''}</span></div>)}</div>}
      </section>
    </>}
  </section>
}
