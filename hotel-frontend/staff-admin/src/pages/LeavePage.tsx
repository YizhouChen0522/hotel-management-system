import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/auth-context'
import { createLeave, leaveAction, leaveTypes, myLeaves, pendingLeaves, type LeaveRequest, type LeaveType, type Page } from '../features/workforce/workforce-api'
import { leaveText } from '../features/workforce/leave-messages'
import { useLocale } from '../i18n/useLocale'

const statuses: Record<number, string> = { 0: '草稿', 1: '待审批', 2: '已批准', 3: '已拒绝', 4: '已取消' }

export function LeavePage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => leaveText(locale, value), [locale])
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
      if (active) setError(cause instanceof Error ? cause.message : l('请假类型读取失败'))
    })
    return () => { active = false }
  }, [l])

  useEffect(() => {
    let active = true
    const request = tab === 'mine' ? myLeaves(page) : pendingLeaves(page)
    request
      .then((value) => { if (active) { setResult(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : l('请假记录读取失败')) })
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
      setMessage(locale === 'en' ? `Draft #${draft.id} created. Review and submit it for approval.` : `草稿 #${draft.id} 已创建。请核对后提交审批。`)
      setKey(crypto.randomUUID())
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('请假创建失败'))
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
      setMessage(locale === 'en' ? `Leave request #${id} updated.` : `请假 #${id} 已更新。`)
      setNote('')
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l('请假操作失败'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="page-heading"><div><h1>{l('请假管理')}</h1><p>{l('申请、提交与审批均由后端校验')}</p></div><button onClick={() => setReload((value) => value + 1)}>{l('刷新')}</button></div>
    <div className="actions"><button aria-pressed={tab === 'mine'} onClick={() => { setTab('mine'); setPage(1); setLoading(true) }}>{l('我的申请')}</button><button aria-pressed={tab === 'pending'} onClick={() => { setTab('pending'); setPage(1); setLoading(true) }}>{l('我的审批队列')}</button></div>
    {tab === 'mine' && canRequest && <form className="form-grid" onSubmit={create}>
      <h2>{l('新建请假草稿')}</h2>
      <label>{l('类型')}<select required value={typeId} onChange={(event) => setTypeId(event.target.value)}><option value="">{l('请选择')}</option>{types.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}</select></label>
      <label>{l('开始')}<input required type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} /></label>
      <label>{l('结束')}<input required type="datetime-local" value={endAt} onChange={(event) => setEndAt(event.target.value)} /></label>
      <label>{l('数量（按类型单位）')}<input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>{l('原因')}<textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <label>{l('附件引用（类型要求时填写）')}<input value={attachment} onChange={(event) => setAttachment(event.target.value)} /></label>
      <button type="submit" disabled={busy}>{l('保存草稿')}</button>
    </form>}
    {tab === 'pending' && <label>{l('审批说明（拒绝时必填）')}<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>}
    {tab === 'mine' && <label>{l('取消原因（取消时必填）')}<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {loading ? <p>{l('正在读取请假…')}</p> : !result?.items.length ? <p className="notice">{l('没有请假记录。')}</p> : <>
      {result.items.map((item) => <div className="record-row" key={item.id}><div>
        <strong>#{item.id} · {types.find((type) => type.id === item.leaveTypeId)?.name || `${l('类型')} #${item.leaveTypeId}`} · {l(statuses[item.status] || String(item.status))}</strong>
        <p>{l('员工 #')}{item.employeeId} · {item.startAt} → {item.endAt} · {item.requestedAmount}</p>
        <p>{item.reason}</p><p>{l('审批路线：')}{item.approvalRoute || l('尚未提交')} · {l('审批人：')}{item.approverUserIdSnapshot ? `#${item.approverUserIdSnapshot}` : l('待认领')}</p>
        {item.decisionNote && <p>{l('审批说明：')}{item.decisionNote}</p>}
      </div><div className="actions">
        {tab === 'mine' && item.status === 0 && <button disabled={busy} onClick={() => void act(item.id, 'submit')}>{l('提交审批')}</button>}
        {tab === 'mine' && [0, 1, 2].includes(item.status) && <button disabled={busy || !note.trim()} onClick={() => void act(item.id, 'cancel')}>{l('取消')}</button>}
        {tab === 'pending' && item.approverUserIdSnapshot === null && <button disabled={busy} onClick={() => void act(item.id, 'claim')}>{l('认领')}</button>}
        {tab === 'pending' && item.approverUserIdSnapshot === session?.user.id && <><button disabled={busy} onClick={() => void act(item.id, 'approve')}>{l('批准')}</button><button disabled={busy || !note.trim()} onClick={() => void act(item.id, 'reject')}>{l('拒绝')}</button></>}
      </div></div>)}
      <div className="pager"><span>{locale === 'en' ? `${result.total} requests · Page ${result.page}` : `共 ${result.total} 条 · 第 ${result.page} 页`}</span><button disabled={page <= 1} onClick={() => { setPage(page - 1); setLoading(true) }}>{l("上一页")}</button><button disabled={!result.hasNext} onClick={() => { setPage(page + 1); setLoading(true) }}>{l("下一页")}</button></div>
    </>}
  </section>
}
