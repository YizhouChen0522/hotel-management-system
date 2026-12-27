import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { dateTime } from '../features/reservation/format'
import { AssigneeSelector } from '../features/task-inbox/AssigneeSelector'
import { acceptTask, assignTask, claimTask, listInbox, updateTodo } from '../features/task-inbox/task-inbox-api'
import { taskStatus, workOrderPriority } from '../features/work-order/work-order-labels'
import { ApiError } from '../lib/api/client'
import type { TaskInboxFilters, TaskInboxItem, TaskInboxPage } from '../types/task-inbox'
import { roleLabel, taskTypeLabel } from '../i18n/business-labels'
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
  const l = useCallback((key: string) => i18next.t(key, { ns: 'features.task_inbox.task_copy', lng: locale }), [locale])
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
          ? l("copy.this.account.cannot.access.the.task.inbox")
          : cause instanceof Error ? cause.message : l("copy.could.not.load.tasks"))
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
      setNotice(`Task #${task.id} ${l(label)}. ${l("copy.server.state.was.refreshed")}`)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.action.failed"))
    } finally {
      setBusyId(null)
    }
  }

  return <section>
    <div className="page-heading">
      <div><p className="kicker">{i18next.t('decor.tasks', { ns: 'common', lng: locale })}</p><h2>{l("copy.task.inbox")}</h2><p>{l("copy.task.status.assignment.and.action.rules.come.from.the.server")}</p></div>
      <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button>
    </div>
    <div className="room-status-filters" aria-label={l("copy.task.scope")}>
      <button type="button" className={applied.scope === 'mine' ? 'selected' : ''} onClick={() => changeScope('mine')}>{l("copy.assigned.to.me")}</button>
      <button type="button" className={applied.scope === 'claimable' ? 'selected' : ''} onClick={() => changeScope('claimable')}>{l("copy.claimable")}</button>
      <button type="button" className={applied.scope === 'team' ? 'selected' : ''} onClick={() => changeScope('team')}>{l("copy.team.tasks")}</button>
    </div>
    <form className="filter-bar" onSubmit={search}>
      <label>{l("copy.page.size")}<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); setLoading(true) }}><option value="5">5</option><option value="10">10</option><option value="20">20</option></select></label>
      <label>{l("copy.task.status")}<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
        <option value="">{l("copy.all.statuses")}</option><option value="0">{l("copy.pending")}</option><option value="1">{l("copy.in.progress")}</option><option value="4">{l("copy.blocked")}</option><option value="2">{l("copy.completed")}</option><option value="3">{l("copy.cancelled")}</option>
      </select></label>
      <label>{l("copy.task.type")}<select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
        <option value="">{l("copy.all.types")}</option>{[0, 1, 3, 4, 5, 6].map((code) => <option key={code} value={code}>{taskTypeLabel(code, locale)}</option>)}
      </select></label>
      {applied.scope === 'team' && <label>{l("copy.target.role")}<select value={filters.targetRole} onChange={(event) => setFilters({ ...filters, targetRole: event.target.value })}>
        <option value="">{l("copy.all.roles")}</option>
        {['STAFF', 'FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].map((role) => <option key={role} value={role}>{roleLabel(role, locale)}</option>)}
      </select></label>}
      {applied.scope === 'team' && <label>{l("copy.assignee.id")}<input type="number" min="1" value={filters.assigneeId} onChange={(event) => setFilters({ ...filters, assigneeId: event.target.value })} placeholder={l("copy.employee.id")} /></label>}
      <label>{l("copy.search")}<input maxLength={80} value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder={l("copy.task.id.title.or.room.number")} /></label>
      <button type="submit">{l("copy.filter")}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading && <p className="notice">{l("copy.loading.tasks")}</p>}
    {result && <>
      <p className="room-board-count">{i18next.t('list.tasksPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</p>
      {result.items.length === 0 ? <p className="notice">{l("copy.no.tasks.match.these.filters")}</p> : <div className="work-order-list">
        {result.items.map((task) => <article className="panel task-inbox-card" key={task.id}>
          <div className="panel-heading"><div><small>{taskTypeLabel(task.taskType, locale)} · {i18next.t('label.task', { ns: 'common', lng: locale })} #{task.id}</small><h3>{task.title}</h3></div><strong>{taskStatus(task.status, locale)}</strong></div>
          <p>{task.description || l("copy.no.description")}</p>
          <div className="room-board-facts"><span>{task.roomNumber ? `${l("copy.room")} ${task.roomNumber}` : task.targetRole ? `${l("copy.target.role")} ${roleLabel(task.targetRole, locale)}` : l("copy.general.task")}{task.priority != null ? ` · ${l("copy.priority")} ${workOrderPriority(task.priority, locale)}` : ''}</span><span>{l("copy.assignee")}: {task.assignees || l("copy.unclaimed.unassigned")}</span><span>{l("copy.created")} {dateTime(task.createTime, locale)} · {l("copy.updated")} {dateTime(task.updateTime, locale)}</span></div>
          <div className="room-board-links"><Link to={`/tasks/${task.id}`}>{l("copy.view.task.details")}</Link>{destination(task) && <Link to={destination(task)!}>{l("copy.open.related.record")}</Link>}</div>
          {task.status !== 2 && task.status !== 3 && <div className="task-inbox-actions">
            {task.claimable && <button type="button" disabled={busyId != null} onClick={() => void run(task, () => claimTask(task.id), 'copy.claimed')}>{l("copy.claim")}</button>}
            {task.taskType !== 6 && task.myTodoId != null && task.myTodoStatus === 0 && <button type="button" disabled={busyId != null} onClick={() => void run(task, () => acceptTask(task.id), 'copy.accepted')}>{l("copy.accept")}</button>}
            {task.myTodoId != null && [1, 3].includes(task.myTodoStatus ?? -1) && <label>{l("copy.work.notes")}<input maxLength={500} value={notes[task.id] || ''} onChange={(event) => setNotes({ ...notes, [task.id]: event.target.value })} /></label>}
            {task.myTodoId != null && task.myTodoStatus === 1 && <button type="button" disabled={busyId != null || !notes[task.id]?.trim()} onClick={() => void run(task, () => updateTodo(task.myTodoId!, 'block', notes[task.id]), 'copy.marked.blocked')}>{l("copy.mark.blocked")}</button>}
            {task.myTodoId != null && task.myTodoStatus === 3 && <button type="button" disabled={busyId != null} onClick={() => void run(task, () => updateTodo(task.myTodoId!, 'resume', notes[task.id] || ''), 'copy.resumed')}>{l("copy.resume.work")}</button>}
            {task.completionRoute === 'TASK' && task.myTodoId != null && task.myTodoStatus === 1 && <button type="button" className="primary-button" disabled={busyId != null} onClick={() => void run(task, () => updateTodo(task.myTodoId!, 'complete', notes[task.id] || ''), 'copy.completed')}>{l("copy.complete.task")}</button>}
            {manager && task.assignmentSupported && <button type="button" onClick={() => setAssigningTaskId(assigningTaskId === task.id ? null : task.id)}>{l(task.assignees ? "copy.reassign" : "copy.select.assignee")}</button>}
            {manager && task.assignmentSupported && assigningTaskId === task.id && <div className="task-inbox-assignment"><AssigneeSelector taskId={task.id} value={assignees[task.id] ?? null} onChange={(id) => setAssignees({ ...assignees, [task.id]: id })} disabled={busyId != null} /><button type="button" disabled={busyId != null || !assignees[task.id]} onClick={() => void run(task, () => assignTask(task.id, assignees[task.id]!, Boolean(task.assignees)), 'copy.assigned')}>{l("copy.confirm.assignment")}</button></div>}
          </div>}
        </article>)}
      </div>}
      <div className="pager"><button type="button" disabled={page === 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>{l("copy.previous")}</button><span>{page} / {Math.max(1, Math.ceil(result.total / result.pageSize))}</span><button type="button" disabled={!result.hasNext} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>{l("copy.next")}</button></div>
    </>}
  </section>
}
