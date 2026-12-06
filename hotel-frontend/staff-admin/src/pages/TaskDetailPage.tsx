import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { acceptTask, getTaskDetail, updateTodo } from '../features/task-inbox/task-inbox-api'
import { dateTime } from '../features/reservation/format'
import { taskRecordType, taskStatus } from '../features/work-order/work-order-labels'
import type { TaskDetail } from '../types/task-inbox'

const taskTypes: Record<number, string> = {
  0: '退房周转', 1: '一般任务', 3: '维修工单',
  4: '在住清洁', 5: '房间修复', 6: '宾客服务',
}

export function TaskDetailPage() {
  const id = Number(useParams().taskId)
  const validId = Number.isSafeInteger(id) && id > 0
  const [detail, setDetail] = useState<TaskDetail | null>(null)
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!validId) return
    const controller = new AbortController()
    getTaskDetail(id, controller.signal)
      .then((value) => { setDetail(value); setError('') })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '任务详情读取失败')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, validId, reload])

  async function run(action: 'accept' | 'block' | 'resume' | 'complete') {
    if (!detail || busy) return
    setBusy(true)
    setError('')
    try {
      if (action === 'accept') await acceptTask(id)
      else if (detail.myTodo) await updateTodo(detail.myTodo.id, action, note)
      setNote('')
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '任务操作失败')
    } finally {
      setBusy(false)
    }
  }

  const task = detail?.view.task
  const todo = detail?.myTodo
  const context = detail?.context
  const businessLink = context?.workOrderId
    ? `/work-orders/${context.workOrderId}`
    : context?.roomId && task && [0, 4, 5].includes(task.taskType)
      ? `/housekeeping?roomId=${context.roomId}` : null

  return <section>
    <div className="page-heading"><div><p className="kicker">OPERATIONS · TASK DETAIL</p><h2>Task #{id}</h2></div>
      <div className="actions"><Link to="/tasks">返回任务中心</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : '任务编号无效'}</p>}
    {validId && loading && <p className="notice">正在读取后端任务事实…</p>}
    {task && detail && <>
      <article className="panel finance-detail"><h3>{task.title}</h3>
        <p>{taskTypes[task.taskType] || `任务类型 ${task.taskType}`} · {taskStatus(task.status)}</p>
        <p>{task.description || '未填写描述'}</p>
        <div className="room-board-facts"><span>创建 {dateTime(task.createTime)}</span><span>更新 {dateTime(task.updateTime)}</span>
          <span>创建人 #{task.createdBy}</span><span>目标角色 {task.targetRole || '未指定'}</span>
          <span>部门 {task.departmentId == null ? '未指定' : `#${task.departmentId}`}</span>
          <span>来源 {context?.workOrderId ? `WorkOrder #${context.workOrderId}` : context?.turnoverId ? `Turnover #${context.turnoverId}` : task.sourceKey || '一般任务'}</span>
          {context?.roomId && <span>房间 {context.roomNumber || `#${context.roomId}`}</span>}
        </div>
        {businessLink && <p><Link to={businessLink}>进入关联业务页面</Link></p>}
      </article>
      {(task.status === 4 || todo?.status === 3) && <article className="panel task-blocker" role="status">
        <h3>当前受阻</h3>
        <p>{detail.blockReason || '后端未记录受阻原因；请查看处理记录并联系标记人。'}</p>
        {detail.blockedAt && <p>标记时间 {dateTime(detail.blockedAt)} · 操作人 #{detail.blockedBy}</p>}
        <p>请先按关联业务流程解除阻碍；恢复动作仍由后端校验当前任务及负责人。</p>
      </article>}
      <article className="panel"><h3>负责人</h3>
        {detail.view.assignments.length ? detail.view.assignments.map((assignment) => <div className="record-row" key={assignment.id}>
          <span>员工 #{assignment.assigneeUserId} · {assignment.isCurrent ? '当前分派' : '历史分派'}</span>
          <small>分派人 #{assignment.assignedBy} · {dateTime(assignment.createTime)}</small>
        </div>) : <p className="notice">尚未分派；可返回任务中心查看认领入口。</p>}
      </article>
      {todo && task.status !== 2 && task.status !== 3 && <article className="panel finance-confirm"><h3>我的处理动作</h3>
        {todo.status === 0 && <button type="button" disabled={busy} onClick={() => void run('accept')}>接受任务</button>}
        {todo.status === 1 && <><label>受阻原因 / 处理备注<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <div className="actions"><button type="button" disabled={busy || !note.trim()} onClick={() => void run('block')}>标记受阻</button>
            {task.taskType === 1 && !task.sourceKey?.startsWith('CASH_TRANSFER:') && <button type="button" disabled={busy} onClick={() => void run('complete')}>完成一般任务</button>}</div></>}
        {todo.status === 3 && <button type="button" disabled={busy} onClick={() => void run('resume')}>恢复处理</button>}
      </article>}
      <article className="panel"><h3>处理记录</h3>
        {detail.view.records.length ? [...detail.view.records].reverse().map((record) => <div className="record-row" key={record.id}>
          <strong>{taskRecordType(record.recordType)}</strong><span>{record.detail || '无附加说明'}</span>
          <small>员工 #{record.actorUserId} · {dateTime(record.createTime)}</small>
        </div>) : <p className="notice">暂无处理记录。</p>}
      </article>
    </>}
  </section>
}
