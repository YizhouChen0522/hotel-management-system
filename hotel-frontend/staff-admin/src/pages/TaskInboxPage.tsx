import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { dateTime } from '../features/reservation/format'
import { AssigneeSelector } from '../features/task-inbox/AssigneeSelector'
import { acceptTask, assignTask, claimTask, listInbox, updateTodo } from '../features/task-inbox/task-inbox-api'
import { taskStatus, workOrderPriority } from '../features/work-order/work-order-labels'
import { ApiError } from '../lib/api/client'
import type { TaskInboxFilters, TaskInboxItem, TaskInboxPage } from '../types/task-inbox'
import { taskText, taskTypeLabel } from '../features/task-inbox/task-copy'
import { useLocale } from '../i18n/useLocale'

function destination(task: TaskInboxItem) {
  if (task.workOrderId != null) return `/work-orders/${task.workOrderId}`
  if (task.roomId != null && [0, 4, 5].includes(task.taskType)) return `/housekeeping?roomId=${task.roomId}`
  return null
}

function initialFilters(): TaskInboxFilters {
  return { scope: 'mine', status: '', type: '', targetRole: '', assigneeId: '', query: '' }
}

export function TaskInboxPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => taskText(locale, value), [locale])
  const { session } = useAuth()
  const [params] = useSearchParams()
  const manager = session?.roles.some((role) => ['MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role)) || false
  const [filters, setFilters] = useState<TaskInboxFilters>(() => ({
    ...initialFilters(), scope: params.get('scope') === 'team' ? 'team' : 'mine',
    status: params.get('status') || '',
    type: params.get('type') || '',
    query: params.get('query') || '',
  }))
  const [applied, setApplied] = useState<TaskInboxFilters>(filters)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [result, setResult] = useState<TaskInboxPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [assignees, setAssignees] = useState<Record<number, number | null>>({})
  const [assigningTaskId, setAssigningTaskId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listInbox(applied, page, pageSize, controller.signal)
      .then((value) => { setResult(value); setError('') })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setResult(null)
        setError(cause instanceof ApiError && cause.status === 403
          ? l('当前账号没有任务中心读取权限。')
          : cause instanceof Error ? cause.message : l('任务读取失败'))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [applied, page, pageSize, reload, l])

  function changeScope(scope: TaskInboxFilters['scope']) {
    const next = { ...filters, scope, assigneeId: scope === 'team' ? filters.assigneeId : '' }
    setFilters(next)
    setApplied(next)
    setPage(1)
    setLoading(true)
  }

  function search(event: FormEvent) {
    event.preventDefault()
    setApplied({ ...filters })
    setPage(1)
    setLoading(true)
  }

  async function run(task: TaskInboxItem, action: () => Promise<unknown>, label: string) {
    if (busyId != null) return
    setBusyId(task.id)
    setError('')
    try {
      await action()
      setNotice(`Task #${task.id} ${l(label)}. ${l('已重新读取后端状态。')}`)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('操作失败'))
    } finally {
      setBusyId(null)
    }
  }

  return <section>
    <div className="page-heading">
      <div><p className="kicker">OPERATIONS · TASKS</p><h2>{l('员工任务中心')}</h2><p>{l('任务状态、分派和执行规则均来自酒店后端。')}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l('刷新')}</button>
    </div>
    <div className="room-status-filters" aria-label={l('任务范围')}>
      <button type="button" className={applied.scope === 'mine' ? 'selected' : ''} onClick={() => changeScope('mine')}>{l('分配给我')}</button>
      <button type="button" className={applied.scope === 'claimable' ? 'selected' : ''} onClick={() => changeScope('claimable')}>{l('可认领')}</button>
      <button type="button" className={applied.scope === 'team' ? 'selected' : ''} onClick={() => changeScope('team')}>{l('团队任务')}</button>
    </div>
    <form className="filter-bar" onSubmit={search}>
      <label>{l('每页条数')}<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); setLoading(true) }}><option value="5">5</option><option value="10">10</option><option value="20">20</option></select></label>
      <label>{l('任务状态')}<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
        <option value="">{l('全部状态')}</option><option value="0">{l('待处理')}</option><option value="1">{l('处理中')}</option><option value="4">{l('受阻')}</option><option value="2">{l('已完成')}</option><option value="3">{l('已取消')}</option>
      </select></label>
      <label>{l('任务类型')}<select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
        <option value="">{l('全部类型')}</option>{[0, 1, 3, 4, 5, 6].map((code) => <option key={code} value={code}>{taskTypeLabel(code, locale)}</option>)}
      </select></label>
      {applied.scope === 'team' && <label>{l('目标角色')}<select value={filters.targetRole} onChange={(event) => setFilters({ ...filters, targetRole: event.target.value })}>
        <option value="">{l('全部角色')}</option>
        {['STAFF', 'FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].map((role) => <option key={role} value={role}>{role}</option>)}
      </select></label>}
      {applied.scope === 'team' && <label>{l('负责人 ID')}<input type="number" min="1" value={filters.assigneeId} onChange={(event) => setFilters({ ...filters, assigneeId: event.target.value })} placeholder={l('员工 ID')} /></label>}
      <label>{l('关键词')}<input maxLength={80} value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder={l('任务编号、标题、房号')} /></label>
      <button type="submit">{l('筛选')}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading && <p className="notice">{l('正在读取任务…')}</p>}
    {result && <>
      <p className="room-board-count">{locale === 'en' ? `${result.total} tasks · Page ${result.page}` : `共 ${result.total} 条 · 第 ${result.page} 页`}</p>
      {result.items.length === 0 ? <p className="notice">{l('没有符合条件的任务。')}</p> : <div className="work-order-list">
        {result.items.map((task) => <article className="panel task-inbox-card" key={task.id}>
          <div className="panel-heading"><div><small>{taskTypeLabel(task.taskType, locale)} · Task #{task.id}</small><h3>{task.title}</h3></div><strong>{taskStatus(task.status, locale)}</strong></div>
          <p>{task.description || l('无描述')}</p>
          <div className="room-board-facts"><span>{task.roomNumber ? `${l('房间')} ${task.roomNumber}` : task.targetRole ? `${l('目标角色')} ${task.targetRole}` : l('一般任务')}{task.priority != null ? ` · ${l('优先级')} ${workOrderPriority(task.priority, locale)}` : ''}</span><span>{l('负责人')}：{task.assignees || l('待认领/分派')}</span><span>{l('创建')} {dateTime(task.createTime, locale)} · {l('更新')} {dateTime(task.updateTime, locale)}</span></div>
          <div className="room-board-links"><Link to={`/tasks/${task.id}`}>{l('查看任务详情')}</Link>{destination(task) && <Link to={destination(task)!}>{l('进入业务详情')}</Link>}</div>
          {task.status !== 2 && task.status !== 3 && <div className="task-inbox-actions">
            {task.claimable && <button type="button" disabled={busyId != null} onClick={() => void run(task, () => claimTask(task.id), '已认领')}>{l('认领')}</button>}
            {task.taskType !== 6 && task.myTodoId != null && task.myTodoStatus === 0 && <button type="button" disabled={busyId != null} onClick={() => void run(task, () => acceptTask(task.id), '已接受')}>{l('接受')}</button>}
            {task.myTodoId != null && [1, 3].includes(task.myTodoStatus ?? -1) && <label>{l('处理备注')}<input maxLength={500} value={notes[task.id] || ''} onChange={(event) => setNotes({ ...notes, [task.id]: event.target.value })} /></label>}
            {task.myTodoId != null && task.myTodoStatus === 1 && <button type="button" disabled={busyId != null || !notes[task.id]?.trim()} onClick={() => void run(task, () => updateTodo(task.myTodoId!, 'block', notes[task.id]), '已标记受阻')}>{l('标记受阻')}</button>}
            {task.myTodoId != null && task.myTodoStatus === 3 && <button type="button" disabled={busyId != null} onClick={() => void run(task, () => updateTodo(task.myTodoId!, 'resume', notes[task.id] || ''), '已恢复')}>{l('恢复处理')}</button>}
            {task.completionRoute === 'TASK' && task.myTodoId != null && task.myTodoStatus === 1 && <button type="button" className="primary-button" disabled={busyId != null} onClick={() => void run(task, () => updateTodo(task.myTodoId!, 'complete', notes[task.id] || ''), '已完成')}>{l('完成任务')}</button>}
            {manager && task.assignmentSupported && <button type="button" onClick={() => setAssigningTaskId(assigningTaskId === task.id ? null : task.id)}>{l(task.assignees ? '重新分派' : '选择负责人')}</button>}
            {manager && task.assignmentSupported && assigningTaskId === task.id && <div className="task-inbox-assignment"><AssigneeSelector taskId={task.id} value={assignees[task.id] ?? null} onChange={(id) => setAssignees({ ...assignees, [task.id]: id })} disabled={busyId != null} /><button type="button" disabled={busyId != null || !assignees[task.id]} onClick={() => void run(task, () => assignTask(task.id, assignees[task.id]!, Boolean(task.assignees)), '已分派')}>{l('确认分派')}</button></div>}
          </div>}
        </article>)}
      </div>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>{l('上一页')}</button><span>{page} / {Math.max(1, Math.ceil(result.total / result.pageSize))}</span><button type="button" disabled={!result.hasNext} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>{l('下一页')}</button></div>
    </>}
  </section>
}
