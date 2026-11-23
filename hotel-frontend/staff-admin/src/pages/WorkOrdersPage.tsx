import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getRoomBoard } from '../features/front-desk/front-desk-api'
import { dateTime } from '../features/reservation/format'
import { createWorkOrder, listWorkOrders } from '../features/work-order/work-order-api'
import { roomStatus, taskStatus, workOrderPriority, workOrderStatus } from '../features/work-order/work-order-labels'
import { ApiError } from '../lib/api/client'
import type { RoomBoardItem } from '../types/front-desk'
import type { WorkOrderFilters, WorkOrderPage } from '../types/work-order'

function filterState(roomId: string): WorkOrderFilters {
  return { status: '', roomId, severity: '', assigneeId: '', query: '' }
}

export function WorkOrdersPage() {
  const [params] = useSearchParams()
  const roomFromLink = params.get('roomId') || ''
  return <WorkOrdersContent key={roomFromLink} roomFromLink={roomFromLink} />
}

function WorkOrdersContent({ roomFromLink }: { roomFromLink: string }) {
  const navigate = useNavigate()
  const [filters, setFilters] = useState<WorkOrderFilters>(() => filterState(roomFromLink))
  const [applied, setApplied] = useState<WorkOrderFilters>(() => filterState(roomFromLink))
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<WorkOrderPage | null>(null)
  const [rooms, setRooms] = useState<RoomBoardItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [roomId, setRoomId] = useState(roomFromLink)
  const [damageType, setDamageType] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState('MEDIUM')
  const [blocking, setBlocking] = useState(true)
  const [requestKey] = useState(() => `staff-${crypto.randomUUID()}`)

  useEffect(() => {
    const controller = new AbortController()
    listWorkOrders(applied, page, controller.signal)
      .then((value) => { setResult(value); setError('') })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setResult(null)
        setError(cause instanceof ApiError && cause.status === 403
          ? '当前账号没有维修工单读取权限。'
          : cause instanceof Error ? cause.message : '工单读取失败')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [applied, page, reload])

  useEffect(() => {
    const controller = new AbortController()
    getRoomBoard(controller.signal)
      .then((value) => setRooms(value.rooms))
      .catch(() => { /* The list remains usable if room choices cannot be read. */ })
    return () => controller.abort()
  }, [])

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setPage(1)
    setApplied({ ...filters })
  }

  async function submitWorkOrder(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const created = await createWorkOrder({
        roomId: Number(roomId),
        requestKey,
        damageType: damageType.trim(),
        description: description.trim(),
        severity,
        blocksRoomRelease: blocking,
      })
      navigate(`/work-orders/${created.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创建工单失败')
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading">
      <div><p className="kicker">OPERATIONS · MAINTENANCE</p><h2>维修工单</h2><p>查看房间故障，并通过正式任务流程处理。</p></div>
      <div className="actions">
        <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>刷新</button>
        <button type="button" className="primary-button" onClick={() => setCreating((value) => !value)}>{creating ? '收起表单' : '创建工单'}</button>
      </div>
    </div>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {creating && <form className="panel form-grid work-order-create" onSubmit={submitWorkOrder}>
      <h3>报告房间故障</h3>
      <label>房间<select required value={roomId} onChange={(event) => setRoomId(event.target.value)}>
        <option value="">选择房间</option>
        {rooms.map((room) => <option key={room.roomId} value={room.roomId}>{room.roomNumber} · {room.roomTypeName} · {roomStatus(room.roomStatus)}</option>)}
      </select></label>
      <label>优先级<select value={severity} onChange={(event) => setSeverity(event.target.value)}>
        <option value="LOW">低</option><option value="MEDIUM">中</option><option value="HIGH">高</option><option value="CRITICAL">紧急</option>
      </select></label>
      <label className="wide">问题类型 / 标题<input required maxLength={80} value={damageType} onChange={(event) => setDamageType(event.target.value)} placeholder="例如：空调故障" /></label>
      <label className="wide">问题描述<textarea required maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label className="wide work-order-check"><input type="checkbox" checked={blocking} onChange={(event) => setBlocking(event.target.checked)} />阻断放房 / 影响可售</label>
      <div className="wide actions"><button type="submit" className="primary-button" disabled={busy || !roomId}>{busy ? '提交中…' : '创建工单'}</button></div>
    </form>}
    <form className="filter-bar" onSubmit={applyFilters}>
      <label>状态<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
        <option value="">全部</option><option value="0">待处理</option><option value="1">已完成</option><option value="2">已取消</option>
      </select></label>
      <label>房间<select value={filters.roomId} onChange={(event) => setFilters({ ...filters, roomId: event.target.value })}>
        <option value="">全部房间</option>{rooms.map((room) => <option key={room.roomId} value={room.roomId}>{room.roomNumber}</option>)}
      </select></label>
      <label>优先级<select value={filters.severity} onChange={(event) => setFilters({ ...filters, severity: event.target.value })}>
        <option value="">全部</option><option value="0">低</option><option value="1">中</option><option value="2">高</option><option value="3">紧急</option>
      </select></label>
      <label>负责人用户 ID<input type="number" min="1" value={filters.assigneeId} onChange={(event) => setFilters({ ...filters, assigneeId: event.target.value })} placeholder="用户 ID" /></label>
      <label>关键词<input maxLength={80} value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder="房号 / 类型 / 描述 / 编号" /></label>
      <button type="submit">筛选</button>
    </form>
    {loading && <p className="notice">{result ? '正在刷新工单…' : '正在读取工单…'}</p>}
    {result && <>
      <p className="room-board-count">共 {result.total} 条工单 · 第 {result.page} 页</p>
      {result.items.length === 0 ? <p className="notice">没有符合条件的工单。</p> : <div className="work-order-list">
        {result.items.map((item) => <Link className="work-order-row" to={`/work-orders/${item.id}`} key={item.id}>
          <div className="work-order-row-main"><strong>#{item.id} · {item.damageType}</strong><span>房间 {item.roomNumber} · {item.roomTypeName}</span><span>{item.description}</span></div>
          <div className="work-order-row-meta"><strong>{workOrderStatus(item.status)} · {taskStatus(item.taskStatus)}</strong><span>优先级 {workOrderPriority(item.severity)}{item.blocksRoomRelease ? ' · 阻断放房' : ''}</span><span>负责人 {item.assignees || '待认领/分派'}</span><span>创建 {dateTime(item.createTime)} · 更新 {dateTime(item.updateTime)}</span></div>
        </Link>)}
      </div>}
      <div className="pager"><button type="button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>上一页</button><span>{page}</span><button type="button" disabled={!result.hasNext} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>下一页</button></div>
    </>}
    {!result && !loading && !error && <p className="notice">暂无工单数据。</p>}
  </section>
}
