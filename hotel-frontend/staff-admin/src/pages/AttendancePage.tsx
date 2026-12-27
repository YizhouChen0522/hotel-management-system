import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/auth-context'
import { correctionAction, corrections, createCorrection, currentAttendance, myAttendance, punch, teamAttendance, type AttendanceCorrection, type AttendanceSession, type Page } from '../features/workforce/workforce-api'
import { useLocale } from '../i18n/useLocale'
import { attendanceCorrectionLabel } from '../i18n/business-labels'

export function AttendancePage() {
  const { locale } = useLocale()
  const l = useCallback((key: string) => i18next.t(key, { ns: 'features.workforce.attendance_messages', lng: locale }), [locale])
  const { session } = useAuth()
  const canManage = session?.roles.some((role) => ['HR_ADMIN', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canPunch = !session?.roles.includes('OWNER')
  const [tab, setTab] = useState<'mine' | 'team'>('mine')
  const [page, setPage] = useState(1)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [filters, setFilters] = useState({ from: '', to: '', employeeId: '' })
  const [result, setResult] = useState<Page<AttendanceSession> | null>(null)
  const [current, setCurrent] = useState<AttendanceSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [correctionTab, setCorrectionTab] = useState<'mine' | 'pending'>('mine')
  const [correctionPage, setCorrectionPage] = useState(1)
  const [correctionResult, setCorrectionResult] = useState<Page<AttendanceCorrection> | null>(null)
  const [correctionError, setCorrectionError] = useState('')
  const [correctionType, setCorrectionType] = useState('MISSING_CHECK_OUT')
  const [correctionSessionId, setCorrectionSessionId] = useState('')
  const [requestedCheckIn, setRequestedCheckIn] = useState('')
  const [requestedCheckOut, setRequestedCheckOut] = useState('')
  const [correctionReason, setCorrectionReason] = useState('')
  const [decisionNote, setDecisionNote] = useState('')
  const [correctionKey, setCorrectionKey] = useState(() => crypto.randomUUID())

  useEffect(() => {
    let active = true
    const list = tab === 'mine'
      ? myAttendance(page, filters.from, filters.to)
      : teamAttendance(page, filters.employeeId, filters.from, filters.to)
    Promise.all([list, currentAttendance()])
      .then(([rows, open]) => { if (active) { setResult(rows); setCurrent(open); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l("copy.could.not.load.attendance")) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tab, page, filters, reload, l])

  useEffect(() => {
    let active = true
    corrections(correctionPage, correctionTab === 'pending')
      .then((value) => { if (active) { setCorrectionResult(value); setCorrectionError('') } })
      .catch((cause: unknown) => { if (active) setCorrectionError(cause instanceof Error ? cause.message : l("copy.could.not.load.corrections")) })
    return () => { active = false }
  }, [correctionTab, correctionPage, reload, l])

  function search(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setLoading(true)
    setFilters({ from: from || '', to: to || '', employeeId: employeeId.trim() })
  }

  async function record(action: 'check-in' | 'check-out') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await punch(action, crypto.randomUUID())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l("copy.clock.action.failed"))
    } finally {
      setBusy(false)
    }
  }

  async function requestCorrection(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setCorrectionError('')
    try {
      await createCorrection({
        correctionType,
        sessionId: correctionSessionId ? Number(correctionSessionId) : undefined,
        requestedCheckIn: requestedCheckIn || undefined,
        requestedCheckOut: requestedCheckOut || undefined,
        reason: correctionReason.trim(),
        requestKey: correctionKey,
      })
      setCorrectionKey(crypto.randomUUID())
      setCorrectionPage(1)
      setReload((value) => value + 1)
    } catch (cause) {
      setCorrectionError(cause instanceof Error ? cause.message : l("copy.could.not.submit.correction"))
    } finally {
      setBusy(false)
    }
  }

  async function reviewCorrection(id: number, action: 'claim' | 'approve' | 'reject') {
    if (busy) return
    setBusy(true)
    setCorrectionError('')
    try {
      await correctionAction(id, action, decisionNote.trim())
      setDecisionNote('')
      setReload((value) => value + 1)
    } catch (cause) {
      setCorrectionError(cause instanceof Error ? cause.message : l("copy.could.not.process.correction"))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{l("copy.attendance")}</h1><p>{l("copy.clock.times.are.recorded.by.the.hotel.server")}</p></div><button onClick={() => setReload((value) => value + 1)}>{l("copy.refresh")}</button></div>
    {canPunch && <div className="actions"><p>{current ? `${l("copy.checked.in")} · #${current.id} · ${current.effectiveCheckIn}` : l("copy.not.checked.in")}</p><button disabled={busy || loading} onClick={() => void record(current ? 'check-out' : 'check-in')}>{l(current ? "copy.check.out" : "copy.check.in")}</button></div>}
    <div className="actions"><button aria-pressed={tab === 'mine'} onClick={() => { setTab('mine'); setPage(1); setLoading(true) }}>{l("copy.my.attendance")}</button>{canManage && <button aria-pressed={tab === 'team'} onClick={() => { setTab('team'); setPage(1); setLoading(true) }}>{l("copy.authorized.team.view")}</button>}</div>
    <form className="filter-bar" onSubmit={search}>
      <label>{l("copy.start.time")}<input type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>{l("copy.end.time")}<input type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      {tab === 'team' && <label>{l("copy.employee.id")}<input inputMode="numeric" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} /></label>}
      <button type="submit">{l("copy.filter")}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>{l("copy.loading.attendance")}</p> : !result?.items.length ? <p className="notice">{l("copy.no.attendance.records")}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}><div><strong>#{item.id} · {l("copy.employee")}{item.employeeId}</strong><p>{l("copy.check.in")}: {item.effectiveCheckIn}</p><p>{l("copy.check.out")}: {item.effectiveCheckOut || l("copy.in.progress")} · {item.exceptionCode || l("copy.no.exception")}</p></div></div>)}
      <div className="pager"><span>{i18next.t('list.recordsPage', { ns: 'common', lng: locale, count: result.total, page: result.page })}</span><button disabled={page <= 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l("copy.previous")}</button><button disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l("copy.next")}</button></div>
    </>}
    <hr />
    <h2>{l("copy.attendance.exceptions.and.corrections")}</h2>
    <div className="actions">
      <button aria-pressed={correctionTab === 'mine'} onClick={() => { setCorrectionTab('mine'); setCorrectionPage(1) }}>{l("copy.my.requests")}</button>
      {canManage && <button aria-pressed={correctionTab === 'pending'} onClick={() => { setCorrectionTab('pending'); setCorrectionPage(1) }}>{l("copy.awaiting.my.review")}</button>}
    </div>
    {correctionTab === 'mine' && canPunch && <form className="form-grid" onSubmit={requestCorrection}>
      <label>{l("copy.correction.type")}<select value={correctionType} onChange={(event) => setCorrectionType(event.target.value)}>
        {['MISSING_CHECK_IN', 'MISSING_CHECK_OUT', 'ADJUST_CHECK_IN', 'ADJUST_CHECK_OUT'].map((type) => <option key={type} value={type}>{attendanceCorrectionLabel(type, locale)}</option>)}
      </select></label>
      {correctionType !== 'MISSING_CHECK_IN' && <label>{l("copy.attendance.record.id")}<input required inputMode="numeric" value={correctionSessionId} onChange={(event) => setCorrectionSessionId(event.target.value)} /></label>}
      <label>{l("copy.corrected.check.in.time")}<input type="datetime-local" value={requestedCheckIn} onChange={(event) => setRequestedCheckIn(event.target.value)} /></label>
      <label>{l("copy.corrected.check.out.time")}<input type="datetime-local" value={requestedCheckOut} onChange={(event) => setRequestedCheckOut(event.target.value)} /></label>
      <label>{l("copy.reason")}<textarea required maxLength={500} value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label>
      <button disabled={busy}>{l("copy.submit.correction.request")}</button>
    </form>}
    {correctionTab === 'pending' && <label>{l("copy.review.note.required.to.reject")}<textarea value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} /></label>}
    {correctionError && <p className="error-banner" role="alert">{correctionError}</p>}
    {!correctionResult?.items.length ? <p className="notice">{l("copy.no.correction.requests")}</p> : <>
      {correctionResult.items.map((item) => <div className="record-row" key={item.id}><div>
        <strong>{l("copy.correction")}{item.id} · {attendanceCorrectionLabel(item.correctionType, locale)} · {l(['copy.pending.review', 'copy.approved', 'copy.rejected'][item.status] || String(item.status))}</strong>
        <p>{l("copy.employee")}{item.employeeId} · {l("copy.attendance")} #{item.sessionId || l("copy.new.record")} · {item.reason}</p>
        <p>{l("copy.check.in")}: {item.requestedCheckIn || l("copy.keep.original")} · {l("copy.check.out")}: {item.requestedCheckOut || l("copy.keep.original")}</p>
        {item.decisionNote && <p>{l("copy.review.note")}{item.decisionNote}</p>}
      </div><div className="actions">
        {correctionTab === 'pending' && item.approverUserIdSnapshot === null && <button disabled={busy} onClick={() => void reviewCorrection(item.id, 'claim')}>{l("copy.claim")}</button>}
        {correctionTab === 'pending' && item.approverUserIdSnapshot === session?.user.id && <><button disabled={busy} onClick={() => void reviewCorrection(item.id, 'approve')}>{l("copy.approve")}</button><button disabled={busy || !decisionNote.trim()} onClick={() => void reviewCorrection(item.id, 'reject')}>{l("copy.reject")}</button></>}
      </div></div>)}
      <div className="pager"><span>{i18next.t('list.recordsPage', { ns: 'common', lng: locale, count: correctionResult.total, page: correctionResult.page })}</span><button disabled={correctionPage <= 1} onClick={() => setCorrectionPage(correctionPage - 1)}>{l("copy.previous")}</button><button disabled={!correctionResult.hasNext} onClick={() => setCorrectionPage(correctionPage + 1)}>{l("copy.next")}</button></div>
    </>}
  </section>
}
