import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/auth-context'
import { createLeave, leaveAction, leaveTypes, myLeaves, pendingLeaves, type LeaveRequest, type LeaveType, type Page } from '../features/workforce/workforce-api'
import { useLocale } from '../i18n/useLocale'

const statuses: Record<number, string> = {
  0: 'copy.draft',
  1: 'copy.pending.review',
  2: 'copy.approved',
  3: 'copy.rejected',
  4: 'copy.cancelled',
}

export function LeavePage() {
  const { locale } = useLocale()
  const l = useCallback((key: string) => i18next.t(key, { ns: 'features.workforce.leave_messages', lng: locale }), [locale])
  const { session } = useAuth()
  const canRequest = !session?.roles.includes('OWNER')
  const [tab, setTab] = useState<'mine' | 'pending'>('mine')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Page<LeaveRequest> | null>(null)
  const [types, setTypes] = useState<LeaveType[]>([])
  const [typeId, setTypeId] = useState('')
  const [startAt, setStartAt] = useState('')
  const [endAt, setEndAt] = useState('')
  const [amount, setAmount] = useState('1')
  const [reason, setReason] = useState('')
  const [attachment, setAttachment] = useState('')
  const [note, setNote] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    leaveTypes().then((value) => {
      if (active) setTypes(value.items.filter((item) => item.active === 1))
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.leave.types"))
    })
    return () => { active = false }
  }, [l])

  useEffect(() => {
    let active = true
    const request = tab === 'mine' ? myLeaves(page) : pendingLeaves(page)
    request
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.leave.requests")) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tab, page, reload, l])

  async function create(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const draft = await createLeave({
        leaveTypeId: Number(typeId),
        startAt,
        endAt,
        requestedAmount: Number(amount),
        reason: reason.trim(),
        attachmentReference: attachment.trim() || undefined,
        requestKey: key,
      })
      setMessage(i18next.t('leave.draftCreated', { ns: 'common', lng: locale, id: draft.id }))
      setKey(crypto.randomUUID())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.could.not.create.leave.request"))
    } finally {
      setBusy(false)
    }
  }

  async function act(id: number, action: 'submit' | 'claim' | 'approve' | 'reject' | 'cancel') {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await leaveAction(id, action, note.trim())
      setMessage(i18next.t('leave.requestUpdated', { ns: 'common', lng: locale, id }))
      setNote('')
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.leave.action.failed"))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{l("copy.leave.management")}</h1><p>{l("copy.requests.submissions.and.reviews.are.checked.by.the.server")}</p></div><button onClick={() => setReload((value) => value + 1)}>{l("copy.refresh")}</button></div>
    <div className="actions"><button aria-pressed={tab === 'mine'} onClick={() => { setTab('mine'); setPage(1); setLoading(true) }}>{l("copy.my.requests")}</button><button aria-pressed={tab === 'pending'} onClick={() => { setTab('pending'); setPage(1); setLoading(true) }}>{l("copy.my.review.queue")}</button></div>
    {tab === 'mine' && canRequest && <form className="form-grid" onSubmit={create}>
      <h2>{l("copy.new.leave.draft")}</h2>
      <label>{l("copy.type")}<select required value={typeId} onChange={(event) => setTypeId(event.target.value)}><option value="">{l("copy.select")}</option>{types.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}</select></label>
      <label>{l("copy.start")}<input required type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} /></label>
      <label>{l("copy.end")}<input required type="datetime-local" value={endAt} onChange={(event) => setEndAt(event.target.value)} /></label>
      <label>{l("copy.amount.in.type.units")}<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>{l("copy.reason")}<textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <label>{l("copy.attachment.reference.if.required")}<input value={attachment} onChange={(event) => setAttachment(event.target.value)} /></label>
      <button type="submit" disabled={busy}>{l("copy.save.draft")}</button>
    </form>}
    {tab === 'pending' && <label>{l("copy.review.note.required.to.reject")}<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>}
    {tab === 'mine' && <label>{l("copy.cancellation.reason.required")}<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {loading ? <p>{l("copy.loading.leave.requests")}</p> : !result?.items.length ? <p className="notice">{l("copy.no.leave.requests")}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}><div>
        <strong>#{item.id} · {types.find((type) => type.id === item.leaveTypeId)?.name || `${l("copy.type")} #${item.leaveTypeId}`} · {l(statuses[item.status] || String(item.status))}</strong>
        <p>{l("copy.employee")}{item.employeeId} · {item.startAt} → {item.endAt} · {item.requestedAmount}</p>
        <p>{item.reason}</p><p>{l("copy.approval.route")}{item.approvalRoute || l("copy.not.submitted")} · {l("copy.reviewer")}{item.approverUserIdSnapshot ? `#${item.approverUserIdSnapshot}` : l("copy.unclaimed")}</p>
        {item.decisionNote && <p>{l("copy.review.note")}{item.decisionNote}</p>}
      </div><div className="actions">
        {tab === 'mine' && item.status === 0 && <button disabled={busy} onClick={() => void act(item.id, 'submit')}>{l("copy.submit.for.review")}</button>}
        {tab === 'mine' && [0, 1, 2].includes(item.status) && <button disabled={busy || !note.trim()} onClick={() => void act(item.id, 'cancel')}>{l("copy.cancel")}</button>}
        {tab === 'pending' && item.approverUserIdSnapshot === null && <button disabled={busy} onClick={() => void act(item.id, 'claim')}>{l("copy.claim")}</button>}
        {tab === 'pending' && item.approverUserIdSnapshot === session?.user.id && <><button disabled={busy} onClick={() => void act(item.id, 'approve')}>{l("copy.approve")}</button><button disabled={busy || !note.trim()} onClick={() => void act(item.id, 'reject')}>{l("copy.reject")}</button></>}
      </div></div>)}
      <div className="pager"><span>{i18next.t('list.recordsPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</span><button disabled={page <= 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l("copy.previous")}</button><button disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l("copy.next")}</button></div>
    </>}
  </section>
}
