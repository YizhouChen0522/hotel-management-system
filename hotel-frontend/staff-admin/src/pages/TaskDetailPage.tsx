import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { acceptTask, getTaskDetail, updateTodo } from '../features/task-inbox/task-inbox-api'
import { dateTime } from '../features/reservation/format'
import { taskRecordType, taskStatus } from '../features/work-order/work-order-labels'
import type { TaskDetail } from '../types/task-inbox'
import { roleLabel, taskRecordDetailLabel, taskTypeLabel } from '../i18n/business-labels'
import { displayError } from '../i18n/error-display'
import { useLocale } from '../i18n/useLocale'

export function TaskDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.task_inbox.task_copy', lng: locale }), [locale])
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
        if (!controller.signal.aborted) setError(displayError(cause, l("copy.could.not.load.task.details"), locale))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, validId, reload, l, locale])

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
      setError(displayError(cause, l("copy.task.action.failed"), locale))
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
    <div className="page-heading"><div><p className="kicker">{i18next.t('decor.taskDetail', { ns: 'common', lng: locale })}</p><h2>{i18next.t('label.task', { ns: 'common', lng: locale })} #{id}</h2></div>
      <div className="actions"><Link to="/tasks">{l("copy.back.to.tasks")}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{l("copy.refresh")}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : l("copy.invalid.task.id")}</p>}
    {validId && loading && <p className="notice">{l("copy.loading.task.details")}</p>}
    {task && detail && <>
      <article className="panel finance-detail"><h3>{task.title}</h3>
        <p>{taskTypeLabel(task.taskType, locale)} · {taskStatus(task.status, locale)}</p>
        <p>{task.description || l("copy.no.description.provided")}</p>
        <div className="room-board-facts"><span>{l("copy.created")} {dateTime(task.createTime, locale)}</span><span>{l("copy.updated")} {dateTime(task.updateTime, locale)}</span>
          <span>{l("copy.created.by")}{task.createdBy}</span><span>{l("copy.target.role")} {task.targetRole ? roleLabel(task.targetRole, locale) : l("copy.not.specified")}</span>
          <span>{l("copy.department")} {task.departmentId == null ? l("copy.not.specified") : `#${task.departmentId}`}</span>
          <span>{l("copy.source")} {context?.workOrderId
            ? `${i18next.t('label.workOrder', { ns: 'common', lng: locale })} #${context.workOrderId}`
            : context?.turnoverId
              ? `${i18next.t('label.turnover', { ns: 'common', lng: locale })} #${context.turnoverId}`
              : task.sourceKey || l("copy.general.task")}</span>
          {context?.roomId && <span>{l("copy.room")} {context.roomNumber || `#${context.roomId}`}</span>}
        </div>
        {businessLink && <p><Link to={businessLink}>{l("copy.open.related.business.page")}</Link></p>}
      </article>
      {(task.status === 4 || todo?.status === 3) && <article className="panel task-blocker" role="status">
        <h3>{l("copy.currently.blocked")}</h3>
        <p>{detail.blockReason || l("task.missingBlockReasonGuidance")}</p>
        {detail.blockedAt && <p>{l("copy.blocked.at")} {dateTime(detail.blockedAt, locale)} · {l("copy.operator")}{detail.blockedBy}</p>}
        <p>{l("task.resumeGuidance")}</p>
      </article>}
      <article className="panel"><h3>{l("copy.assignee")}</h3>
        {detail.view.assignments.length ? detail.view.assignments.map((assignment) => <div className="record-row" key={assignment.id}>
          <span>{l("copy.employee")}{assignment.assigneeUserId} · {l(assignment.isCurrent ? "copy.current.assignment" : "copy.previous.assignment")}</span>
          <small>{l("copy.assigned.by")}{assignment.assignedBy} · {dateTime(assignment.createTime, locale)}</small>
        </div>) : <p className="notice">{l("copy.unassigned.return.to.the.inbox.to.see.if.this.task.can.be.claimed")}</p>}
      </article>
      {todo && task.status !== 2 && task.status !== 3 && <article className="panel finance-confirm"><h3>{l("copy.my.actions")}</h3>
        {todo.status === 0 && <button type="button" disabled={busy} onClick={() => void run('accept')}>{l("copy.accept.task")}</button>}
        {todo.status === 1 && <><label>{l("copy.block.reason.notes")}<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <div className="actions"><button type="button" disabled={busy || !note.trim()} onClick={() => void run('block')}>{l("copy.mark.blocked")}</button>
            {task.taskType === 1 && !task.sourceKey?.startsWith('CASH_TRANSFER:') && <button type="button" disabled={busy} onClick={() => void run('complete')}>{l("copy.complete.general.task")}</button>}</div></>}
        {todo.status === 3 && <button type="button" disabled={busy} onClick={() => void run('resume')}>{l("copy.resume.work")}</button>}
      </article>}
      <article className="panel"><h3>{l("copy.activity.history")}</h3>
        {detail.view.records.length ? [...detail.view.records].reverse().map((record) => <div className="record-row" key={record.id}>
          <strong>{taskRecordType(record.recordType, locale)}</strong><span>{taskRecordDetailLabel(record.detailCode, record.detailParams, record.detail, locale) || l("copy.no.additional.details")}</span>
          <small>{l("copy.employee")}{record.actorUserId} · {dateTime(record.createTime, locale)}</small>
        </div>) : <p className="notice">{l("copy.no.activity.recorded")}</p>}
      </article>
    </>}
  </section>
}
