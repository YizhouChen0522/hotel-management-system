import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/auth-context'
import { correctionAction, corrections, createCorrection, currentAttendance, myAttendance, punch, teamAttendance, type AttendanceCorrection, type AttendanceSession, type Page } from '../features/workforce/workforce-api'
import { attendanceText } from '../features/workforce/attendance-messages'
import { useLocale } from '../i18n/useLocale'

export function AttendancePage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => attendanceText(locale, value), [locale])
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
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('考勤读取失败')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tab, page, filters, reload, l])

  useEffect(() => {
    let active = true
    corrections(correctionPage, correctionTab === 'pending')
      .then((value) => { if (active) { setCorrectionResult(value); setCorrectionError('') } })
      .catch((cause: unknown) => { if (active) setCorrectionError(cause instanceof Error ? cause.message : l('考勤调整读取失败')) })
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
      setError(cause instanceof Error ? cause.message : l('打卡失败'))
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
      setCorrectionError(cause instanceof Error ? cause.message : l('考勤调整申请失败'))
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
      setCorrectionError(cause instanceof Error ? cause.message : l('考勤调整处理失败'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{l('考勤')}</h1><p>{l('打卡时间由酒店后端记录')}</p></div><button onClick={() => setReload((value) => value + 1)}>{l('刷新')}</button></div>
    {canPunch && <div className="actions"><p>{current ? `${l('当前已签到')} · #${current.id} · ${current.effectiveCheckIn}` : l('当前未签到')}</p><button disabled={busy || loading} onClick={() => void record(current ? 'check-out' : 'check-in')}>{l(current ? '签退' : '签到')}</button></div>}
    <div className="actions"><button aria-pressed={tab === 'mine'} onClick={() => { setTab('mine'); setPage(1); setLoading(true) }}>{l('我的考勤')}</button>{canManage && <button aria-pressed={tab === 'team'} onClick={() => { setTab('team'); setPage(1); setLoading(true) }}>{l('授权管理视图')}</button>}</div>
    <form className="filter-bar" onSubmit={search}>
      <label>{l('开始时间')}<input type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>{l('结束时间')}<input type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      {tab === 'team' && <label>{l('员工 ID')}<input inputMode="numeric" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} /></label>}
      <button type="submit">{l('筛选')}</button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {loading ? <p>{l('正在读取考勤…')}</p> : !result?.items.length ? <p className="notice">{l('没有考勤记录。')}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}><div><strong>#{item.id} · {l('员工 #')}{item.employeeId}</strong><p>{l('签到')}：{item.effectiveCheckIn}</p><p>{l('签退')}：{item.effectiveCheckOut || l('进行中')} · {item.exceptionCode || l('无异常')}</p></div></div>)}
      <div className="pager"><span>{locale === 'en' ? `${result.total} records · Page ${result.page}` : `共 ${result.total} 条 · 第 ${result.page} 页`}</span><button disabled={page <= 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l('上一页')}</button><button disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l('下一页')}</button></div>
    </>}
    <hr />
    <h2>{l('考勤异常与调整')}</h2>
    <div className="actions">
      <button aria-pressed={correctionTab === 'mine'} onClick={() => { setCorrectionTab('mine'); setCorrectionPage(1) }}>{l('我的申请')}</button>
      {canManage && <button aria-pressed={correctionTab === 'pending'} onClick={() => { setCorrectionTab('pending'); setCorrectionPage(1) }}>{l('待我审批')}</button>}
    </div>
    {correctionTab === 'mine' && canPunch && <form className="form-grid" onSubmit={requestCorrection}>
      <label>{l('调整类型')}<select value={correctionType} onChange={(event) => setCorrectionType(event.target.value)}>
        {['MISSING_CHECK_IN', 'MISSING_CHECK_OUT', 'ADJUST_CHECK_IN', 'ADJUST_CHECK_OUT'].map((type) => <option key={type} value={type}>{type}</option>)}
      </select></label>
      {correctionType !== 'MISSING_CHECK_IN' && <label>{l('考勤记录 ID')}<input required inputMode="numeric" value={correctionSessionId} onChange={(event) => setCorrectionSessionId(event.target.value)} /></label>}
      <label>{l('调整后签到时间')}<input type="datetime-local" value={requestedCheckIn} onChange={(event) => setRequestedCheckIn(event.target.value)} /></label>
      <label>{l('调整后签退时间')}<input type="datetime-local" value={requestedCheckOut} onChange={(event) => setRequestedCheckOut(event.target.value)} /></label>
      <label>{l('原因')}<textarea required maxLength={500} value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label>
      <button disabled={busy}>{l('提交调整申请')}</button>
    </form>}
    {correctionTab === 'pending' && <label>{l('审批说明（拒绝时必填）')}<textarea value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} /></label>}
    {correctionError && <p className="error-banner" role="alert">{correctionError}</p>}
    {!correctionResult?.items.length ? <p className="notice">{l('没有考勤调整申请。')}</p> : <>
      {correctionResult.items.map((item) => <div className="record-row" key={item.id}><div>
        <strong>{l('调整 #')}{item.id} · {item.correctionType} · {l(['待审批', '已批准', '已拒绝'][item.status] || String(item.status))}</strong>
        <p>{l('员工 #')}{item.employeeId} · {l('考勤')} #{item.sessionId || l('新记录')} · {item.reason}</p>
        <p>{l('签到')}：{item.requestedCheckIn || l('保留原值')} · {l('签退')}：{item.requestedCheckOut || l('保留原值')}</p>
        {item.decisionNote && <p>{l('审批说明：')}{item.decisionNote}</p>}
      </div><div className="actions">
        {correctionTab === 'pending' && item.approverUserIdSnapshot === null && <button disabled={busy} onClick={() => void reviewCorrection(item.id, 'claim')}>{l('认领')}</button>}
        {correctionTab === 'pending' && item.approverUserIdSnapshot === session?.user.id && <><button disabled={busy} onClick={() => void reviewCorrection(item.id, 'approve')}>{l('批准')}</button><button disabled={busy || !decisionNote.trim()} onClick={() => void reviewCorrection(item.id, 'reject')}>{l('拒绝')}</button></>}
      </div></div>)}
      <div className="pager"><span>{locale === 'en' ? `${correctionResult.total} requests · Page ${correctionResult.page}` : `共 ${correctionResult.total} 条 · 第 ${correctionResult.page} 页`}</span><button disabled={correctionPage <= 1} onClick={() => setCorrectionPage(correctionPage - 1)}>{l('上一页')}</button><button disabled={!correctionResult.hasNext} onClick={() => setCorrectionPage(correctionPage + 1)}>{l('下一页')}</button></div>
    </>}
  </section>
}
