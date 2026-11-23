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

export function WorkOrderDetailPage() {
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
        ? '当前账号没有该工单的读取权限。'
        : cause instanceof Error ? cause.message : '工单详情读取失败')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, reload])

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
      setActionError(cause instanceof Error ? cause.message : '操作失败，请刷新并核对状态')
    } finally {
      setBusy(false)
    }
  }

  const activeAssignments = task?.assignments.filter((item) => item.isCurrent === 1) || []
  const mine = activeAssignments.find((item) => item.assigneeUserId === session?.user.id)
  const open = order?.status === 0

  return <section>
    <Link className="back-link" to="/work-orders">← 返回维修工单</Link>
    <div className="page-heading">
      <div><p className="kicker">OPERATIONS · MAINTENANCE</p><h2>工单 #{id}</h2><p>维修任务及房态由后端分别管理。</p></div>
      <button type="button" onClick={refresh}>刷新</button>
    </div>
    {!Number.isInteger(id) || id < 1 ? <p className="error-banner">工单编号无效。</p> : null}
    {loading && Number.isInteger(id) && id > 0 && <p className="notice">正在读取最新工单状态…</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {actionError && <p className="error-banner" role="alert">{actionError}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {order && task && <>
      <div className="detail-columns">
        <section className="panel"><div className="panel-heading"><h3>{order.damageType}</h3><strong>{workOrderStatus(order.status)}</strong></div>
          <dl className="detail-list">
            <div><dt>房间</dt><dd>{boardItem?.roomNumber || `#${order.roomId}`} · {boardItem ? roomStatus(boardItem.roomStatus) : '房态待读取'}</dd></div>
            <div><dt>优先级</dt><dd>{workOrderPriority(order.severity)}</dd></div>
            <div><dt>影响可售 / 放房</dt><dd>{order.blocksRoomRelease ? '是 · 阻断放房' : '否'}</dd></div>
            <div><dt>任务状态</dt><dd>{taskStatus(task.task.status)}</dd></div>
            <div><dt>负责人</dt><dd>{boardItem?.assignees || '待认领/分派'}</dd></div>
            <div><dt>创建 / 更新</dt><dd>{dateTime(order.createTime)} / {dateTime(boardItem?.updateTime || order.updateTime)}</dd></div>
            <div><dt>完成 / 取消</dt><dd>{dateTime(order.resolvedTime || order.cancelledTime)}</dd></div>
          </dl>
          <p className="work-order-description">{order.description}</p>
          <div className="room-board-links"><Link to={`/rooms?roomId=${order.roomId}`}>在 Room Board 查看房间</Link><Link to={`/work-orders?roomId=${order.roomId}`}>该房间的工单</Link><Link to={`/tasks?scope=team&type=3&query=${order.taskId}`}>任务中心</Link><Link to={`/housekeeping?roomId=${order.roomId}`}>客房清洁 / 放房</Link></div>
        </section>
        <section className="panel"><h3>处理操作</h3>
          <p>完成或取消工单不会直接放房；房间是否可用仍由 Housekeeping Release 检查。</p>
          {open && <div className="work-order-actions">
            {task.task.status === 0 && activeAssignments.length === 0 && <button type="button" disabled={busy} onClick={() => void run(() => claimWorkOrder(order.taskId), '已认领工单')}>认领并开始处理</button>}
            {mine?.status === 0 && <button type="button" disabled={busy} onClick={() => void run(() => acceptWorkOrder(order.taskId), '已接受任务')}>接受任务</button>}
            {manager && <div className="work-order-assignment">
              <AssigneeSelector taskId={order.taskId} value={assigneeId} onChange={setAssigneeId} disabled={busy} />
              <button type="button" disabled={busy || assigneeId == null} onClick={() => void run(() => assignWorkOrder(order.taskId, assigneeId!, activeAssignments.length > 0), activeAssignments.length > 0 ? '已重新分派' : '已分派')}>{activeAssignments.length > 0 ? '重新分派' : '分派负责人'}</button>
            </div>}
            <label>处理备注<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="受阻原因、维修结果或取消原因" /></label>
            {todo?.status === 1 && <button type="button" disabled={busy || !note.trim()} onClick={() => void run(() => updateWorkOrderTodo(todo.id, 'block', note), '任务已标记受阻')}>标记受阻</button>}
            {todo?.status === 3 && <button type="button" disabled={busy} onClick={() => void run(() => updateWorkOrderTodo(todo.id, 'resume', note), '任务已恢复处理')}>恢复处理</button>}
            {mine && todo?.status === 1 && <>
              <label>实际费用（可选）<input type="number" min="0" step="0.01" value={actualCost} onChange={(event) => setActualCost(event.target.value)} /></label>
              <button type="button" className="primary-button" disabled={busy} onClick={() => void run(() => completeWorkOrder(order.id, note, actualCost), '工单已完成，房间仍需合法放房', '确认维修已完成？')}>完成工单</button>
            </>}
            {manager && <button type="button" className="danger-button" disabled={busy} onClick={() => void run(() => cancelWorkOrder(order.id, note), '工单已取消，房间仍需合法放房', '确认取消此工单？')}>取消工单</button>}
          </div>}
          {!open && <p className="notice">此工单已结束，只能查看处理记录。</p>}
        </section>
      </div>
      <section className="panel"><h3>处理记录</h3>
        {task.records.length === 0 ? <p>暂无记录。</p> : <div className="work-order-records">{task.records.map((record) => <div className="record-row" key={record.id}><span>{dateTime(record.createTime)} · 用户 #{record.actorUserId}</span><span>{taskRecordType(record.recordType)}{record.detail ? ` · ${record.detail}` : ''}</span></div>)}</div>}
      </section>
    </>}
  </section>
}
