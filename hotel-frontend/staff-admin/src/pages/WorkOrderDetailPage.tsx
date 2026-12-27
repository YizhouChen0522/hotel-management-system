import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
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


export function WorkOrderDetailPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.work_order.detail_messages').t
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
        ? t("pair.noAccess")
        : displayError(cause, t("pair.loadFailed"), locale))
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
      setActionError(displayError(cause, t("pair.actionFailed"), locale))
    } finally {
      setBusy(false)
    }
  }

  const activeAssignments = task?.assignments.filter((item) => item.isCurrent === 1) || []
  const mine = activeAssignments.find((item) => item.assigneeUserId === session?.user.id)
  const open = order?.status === 0

  return <section>
    <Link className="back-link" to="/work-orders">← {t("pair.back")}</Link>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.maintenance', { ns: 'common', lng: locale })}</p><h2>{t("pair.order")} #{id}</h2><p>{t("pair.intro")}</p></div>
      <button type="button" onClick={refresh}>{t("pair.refresh")}</button>
    </div>
    {!Number.isInteger(id) || id < 1 ? <p className="error-banner">{t("pair.invalid")}</p> : null}
    {loading && Number.isInteger(id) && id > 0 && <p className="notice">{t("pair.loading")}</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {actionError && <p className="error-banner" role="alert">{actionError}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {order && task && <>
      <div className="detail-columns">
        <section className="panel"><div className="panel-heading"><h3>{order.damageType}</h3><strong>{workOrderStatus(order.status, locale)}</strong></div>
          <dl className="detail-list">
            <div><dt>{t("pair.room")}</dt><dd>{boardItem?.roomNumber || `#${order.roomId}`} · {boardItem ? roomStatus(boardItem.roomStatus, locale) : t("pair.roomLoading")}</dd></div>
            <div><dt>{t("pair.priority")}</dt><dd>{workOrderPriority(order.severity, locale)}</dd></div>
            <div><dt>{t("pair.blocks")}</dt><dd>{order.blocksRoomRelease ? t("pair.yesBlocks") : t("pair.no")}</dd></div>
            <div><dt>{t("pair.taskStatus")}</dt><dd>{taskStatus(task.task.status, locale)}</dd></div>
            <div><dt>{t("pair.assignee")}</dt><dd>{boardItem?.assignees || t("pair.unassigned")}</dd></div>
            <div><dt>{t("pair.createdUpdated")}</dt><dd>{dateTime(order.createTime, locale)} / {dateTime(boardItem?.updateTime || order.updateTime, locale)}</dd></div>
            <div><dt>{t("pair.resolvedCancelled")}</dt><dd>{dateTime(order.resolvedTime || order.cancelledTime, locale)}</dd></div>
          </dl>
          <p className="work-order-description">{order.description}</p>
          <div className="room-board-links"><Link to={`/rooms?roomId=${order.roomId}`}>{t("pair.roomBoard")}</Link><Link to={`/work-orders?roomId=${order.roomId}`}>{t("pair.roomOrders")}</Link><Link to={`/tasks?scope=team&type=3&query=${order.taskId}`}>{t("pair.taskInbox")}</Link><Link to={`/housekeeping?roomId=${order.roomId}`}>{t("pair.housekeeping")}</Link></div>
        </section>
        <section className="panel"><h3>{t("pair.actions")}</h3>
          <p>{t("pair.releaseNote")}</p>
          {open && <div className="work-order-actions">
            {task.task.status === 0 && activeAssignments.length === 0 && <button type="button" disabled={busy} onClick={() => void run(() => claimWorkOrder(order.taskId), t("pair.claimed"))}>{t("pair.claim")}</button>}
            {mine?.status === 0 && <button type="button" disabled={busy} onClick={() => void run(() => acceptWorkOrder(order.taskId), t("pair.accepted"))}>{t("pair.accept")}</button>}
            {manager && <div className="work-order-assignment">
              <AssigneeSelector taskId={order.taskId} value={assigneeId} onChange={setAssigneeId} disabled={busy} />
              <button type="button" disabled={busy || assigneeId == null} onClick={() => void run(() => assignWorkOrder(order.taskId, assigneeId!, activeAssignments.length > 0), activeAssignments.length > 0 ? t("pair.reassigned") : t("pair.assigned"))}>{activeAssignments.length > 0 ? t("pair.reassign") : t("pair.assign")}</button>
            </div>}
            <label>{t("pair.note")}<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("pair.notePlaceholder")} /></label>
            {todo?.status === 1 && <button type="button" disabled={busy || !note.trim()} onClick={() => void run(() => updateWorkOrderTodo(todo.id, 'block', note), t("pair.blocked"))}>{t("pair.block")}</button>}
            {todo?.status === 3 && <button type="button" disabled={busy} onClick={() => void run(() => updateWorkOrderTodo(todo.id, 'resume', note), t("pair.resumed"))}>{t("pair.resume")}</button>}
            {mine && todo?.status === 1 && <>
              <label>{t("pair.cost")}<input type="number" min="0" step="0.01" value={actualCost} onChange={(event) => setActualCost(event.target.value)} /></label>
              <button type="button" className="primary-button" disabled={busy} onClick={() => void run(() => completeWorkOrder(order.id, note, actualCost), t("pair.completed"), t("pair.completeConfirm"))}>{t("pair.complete")}</button>
            </>}
            {manager && <button type="button" className="danger-button" disabled={busy} onClick={() => void run(() => cancelWorkOrder(order.id, note), t("pair.cancelled"), t("pair.cancelConfirm"))}>{t("pair.cancel")}</button>}
          </div>}
          {!open && <p className="notice">{t("pair.closed")}</p>}
        </section>
      </div>
      <section className="panel"><h3>{t("pair.history")}</h3>
        {task.records.length === 0 ? <p>{t("pair.noHistory")}</p> : <div className="work-order-records">{task.records.map((record) => <div className="record-row" key={record.id}><span>{dateTime(record.createTime, locale)} · {t("pair.user")} #{record.actorUserId}</span><span>{taskRecordType(record.recordType, locale)}{record.detail ? ` · ${record.detail}` : ''}</span></div>)}</div>}
      </section>
    </>}
  </section>
}
