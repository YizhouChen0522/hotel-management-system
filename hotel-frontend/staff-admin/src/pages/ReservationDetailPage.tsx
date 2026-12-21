import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, apiFetch } from '../lib/api/client'
import {
  addBookingGuest,
  approveReservation,
  assignRoom,
  cancelStaffDirectReservation,
  declineReservation,
  getBookingGuests,
  getDeposit,
  getDepositPayments,
  getDepositRefunds,
  getEligibleRooms,
  getPriceSnapshot,
  getReservation,
} from '../features/reservation/reservation-api'
import { BookingGuestRegistration } from '../features/reservation/BookingGuestRegistration'
import { dateTime, money, reservationStatus } from '../features/reservation/format'
import type {
  AddBookingGuestRequest,
  BookingGuest,
  DepositBalance,
  DepositPayment,
  DepositRefund,
  PriceSnapshot,
  Reservation,
  Room,
} from '../types/reservation'
import {
  checkInReservation,
  confirmGuestRegistration,
  getRoom,
  getStayByBooking,
} from '../features/stay/stay-api'
import type { Room as AssignedRoom } from '../types/reservation'

export function ReservationDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [booking, setBooking] = useState<Reservation | null>(null)
  const [guests, setGuests] = useState<BookingGuest[]>([])
  const [deposit, setDeposit] = useState<DepositBalance | null>(null)
  const [payments, setPayments] = useState<DepositPayment[]>([])
  const [refunds, setRefunds] = useState<DepositRefund[]>([])
  const [price, setPrice] = useState<PriceSnapshot | null>(null)
  const [rooms, setRooms] = useState<Room[]>([])
  const [assignedRoom, setAssignedRoom] = useState<AssignedRoom | null>(null)
  const [existingStayId, setExistingStayId] = useState<number | null>(null)
  const [hotelDate, setHotelDate] = useState<string | null>(null)
  const [guestReadError, setGuestReadError] = useState(false)
  const [roomReadError, setRoomReadError] = useState(false)
  const [stayReadError, setStayReadError] = useState(false)
  const [roomId, setRoomId] = useState('')
  const [reason, setReason] = useState('Front desk reassignment')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmAction, setConfirmAction] = useState<'reject' | 'cancel' | 'assign' | 'checkin' | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const current = await getReservation(id)
      const hasReservationDeposit = current.reservationSource !== 'WALK_IN'
      const [guestResult, depositResult, paymentResult, refundResult, priceResult, roomResult, timeResult] = await Promise.allSettled([
        getBookingGuests(id),
        hasReservationDeposit ? getDeposit(id) : Promise.resolve(null),
        hasReservationDeposit ? getDepositPayments(id) : Promise.resolve(null),
        hasReservationDeposit ? getDepositRefunds(id) : Promise.resolve(null),
        getPriceSnapshot(id),
        getEligibleRooms(id),
        apiFetch<{ hotelDate: string }>('/api/admin/time-context'),
      ])
      setBooking(current)
      setGuests(guestResult.status === 'fulfilled' ? guestResult.value : [])
      setGuestReadError(guestResult.status === 'rejected')
      setDeposit(depositResult.status === 'fulfilled' ? depositResult.value : null)
      setPayments(paymentResult.status === 'fulfilled' ? paymentResult.value?.items ?? [] : [])
      setRefunds(refundResult.status === 'fulfilled' ? refundResult.value?.items ?? [] : [])
      setPrice(priceResult.status === 'fulfilled' ? priceResult.value : null)
      setRooms(roomResult.status === 'fulfilled' ? roomResult.value : [])
      setRoomReadError(roomResult.status === 'rejected')
      setHotelDate(timeResult.status === 'fulfilled' ? timeResult.value.hotelDate : null)
      setRoomId(current.reservedRoomId ? String(current.reservedRoomId) : '')
      const [assignedRoomResult, stayResult] = await Promise.allSettled([
        current.reservedRoomId ? getRoom(current.reservedRoomId) : Promise.resolve(null),
        getStayByBooking(id),
      ])
      setAssignedRoom(assignedRoomResult.status === 'fulfilled' ? assignedRoomResult.value : null)
      setExistingStayId(stayResult.status === 'fulfilled' ? stayResult.value.items[0]?.id ?? null : null)
      setStayReadError(stayResult.status === 'rejected')
    } catch (cause) {
      setError(message(cause))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function run(action: () => Promise<Reservation>, success: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
      await load()
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }

  async function registerGuest(request: AddBookingGuestRequest): Promise<boolean> {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await addBookingGuest(id, request)
      setGuests(await getBookingGuests(id))
      setNotice('住客已登记，请复核资料后办理入住。')
      return true
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 409
        ? `住客登记状态已变化：${cause.message}`
        : message(cause))
      try {
        setGuests(await getBookingGuests(id))
      } catch {
        // Keep the original registration error visible.
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  function confirmReservationAction(action: () => Promise<Reservation>, success: string) {
    setConfirmAction(null)
    void run(action, success)
  }

  function confirmCheckIn() {
    setConfirmAction(null)
    void checkIn()
  }

  async function checkIn() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await confirmGuestRegistration(id)
      const stay = await checkInReservation(id)
      navigate(`/stays/${stay.id}`, { replace: true })
    } catch (cause) {
      setError(message(cause))
      await load()
    } finally {
      setBusy(false)
    }
  }

  if (!Number.isInteger(id) || id <= 0) return <p className="error-banner">预订 ID 无效</p>
  if (loading && !booking) return <p className="state-card">正在读取预订详情…</p>
  if (!booking) return <p className="error-banner">{error || '预订不存在'}</p>

  const selectedRoom = Number(roomId)
  const assignedOptionMissing = booking.reservedRoomId != null && !rooms.some((room) => room.id === booking.reservedRoomId)
  const primaryGuest = guests.find((entry) => entry.role === 'PRIMARY')?.guest
  const approvalBlocker = roomReadError
    ? '可分配房间读取失败，请刷新后重试。'
    : stayReadError
      ? '关联住宿读取失败，请刷新后重试。'
    : !selectedRoom
      ? rooms.length === 0 ? '当前没有可分配房间，请先检查库存与房态。' : '请先选择具体房间。'
      : null
  const checkInBlocker = checkInBlockReason(
    booking,
    guests,
    assignedRoom,
    hotelDate,
    guestReadError,
    stayReadError,
  )
  const checkInReady = checkInBlocker == null

  return (
    <section>
      <Link className="back-link" to="/reservations">← 返回预订列表</Link>
      <div className="page-heading">
        <div>
          <p className="kicker">RESERVATION #{booking.id}</p>
          <h2>{booking.bookerName || '未登记订房人'}</h2>
          <p>{booking.roomTypeName} · {booking.checkInDate} 至 {booking.checkOutDate}</p>
        </div>
        <span className={`status-badge status-${booking.status}`}>{reservationStatus(booking.status)}</span>
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{notice}</p>}

      <div className="summary-grid">
        <article className="summary-card"><span>合同金额</span><strong>{money(booking.totalPrice)}</strong><small>以后端已接受报价为准</small></article>
        <article className="summary-card"><span>已收订金</span><strong>{money(deposit?.received || 0)}</strong><small>{booking.reservationSource === 'WALK_IN' ? 'Walk-in 无预订订金' : `可用 ${money(deposit?.available || 0)}`}</small></article>
        <article className="summary-card"><span>具体房间</span><strong>{booking.reservedRoomNumber || '待分配'}</strong><small>{assignedRoom ? roomStatus(assignedRoom.status) : `Room ID ${booking.reservedRoomId || '—'}`}</small></article>
        <article className="summary-card"><span>来源</span><strong>{booking.reservationSource}</strong><small>{dateTime(booking.createTime)}</small></article>
      </div>

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>合同与订房人</h3><p>原始 Reservation 合同信息</p></div></div>
          <dl className="detail-list">
            <div><dt>Booking ID</dt><dd>#{booking.id}</dd></div>
            <div><dt>订房人</dt><dd>{booking.bookerName || '—'}</dd></div>
            <div><dt>联系信息</dt><dd>{booking.bookerEmail || booking.bookerPhone || '—'}</dd></div>
            <div><dt>房型</dt><dd>{booking.roomTypeName} (#{booking.roomTypeId})</dd></div>
            <div><dt>日期</dt><dd>{booking.checkInDate} → {booking.checkOutDate}</dd></div>
            <div><dt>住客数</dt><dd>{booking.guestCount}</dd></div>
            <div><dt>更新时间</dt><dd>{dateTime(booking.updateTime)}</dd></div>
          </dl>
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>实际住客资料</h3><p>来自 Booking Guest 登记</p></div></div>
          {guests.length === 0 ? <p className="empty-state">尚未登记住客。</p> : guests.map((entry) => (
            <div className="guest-row" key={entry.relationId}>
              <div><strong>{entry.guest.firstName} {entry.guest.lastName}</strong><small>{entry.role} · {entry.guest.nationality || '国籍未填'}</small></div>
              <span>{entry.guest.documentType || '证件未填'}</span>
            </div>
          ))}
        </article>
      </div>

      {stayReadError && <p className="warning-banner">关联 Stay 状态读取失败，暂不显示预订操作；请刷新后重试。</p>}
      {(booking.status === 0 || booking.status === 1) && !existingStayId && !stayReadError && (
        <BookingGuestRegistration
          registeredCount={guests.length}
          guestCount={booking.guestCount}
          hasPrimaryGuest={primaryGuest != null}
          disabled={busy}
          onRegister={registerGuest}
        />
      )}

      <article className="panel">
        <div className="panel-heading"><div><h3>价格快照</h3><p>已锁定的 BookingPriceVersion，不重新调用当前价格。</p></div><strong>{price?.version ? `${price.version.currency} ${price.version.totalPrice}` : '暂无快照'}</strong></div>
        <div className="nightly-grid">
          {price?.nightlyRates.map((night) => <div key={night.id}><span>{night.stayDate}</span><strong>{money(night.rateAmount, price.version?.currency || 'CNY')}</strong><small>{night.rateSource}</small></div>)}
        </div>
      </article>

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>订金与付款</h3><p>Reservation Deposit Ledger</p></div></div>
          {booking.reservationSource === 'WALK_IN' ? (
            <p className="empty-state">Walk-in 没有入住前预订订金；入住后的实际收付款请到 Stay Folio 查看。</p>
          ) : (
            <>
              <dl className="detail-list compact">
                <div><dt>已收</dt><dd>{money(deposit?.received || 0)}</dd></div>
                <div><dt>已退款</dt><dd>{money((deposit?.refunded || 0) + (deposit?.externalRefunded || 0))}</dd></div>
                <div><dt>待退款</dt><dd>{money(deposit?.pendingRefund || 0)}</dd></div>
                <div><dt>已转 Stay Folio</dt><dd>{money(deposit?.transferred || 0)}</dd></div>
              </dl>
              {payments.map((payment) => <div className="record-row" key={payment.id}><span>{payment.paymentMethod}</span><strong>{money(payment.amount)}</strong><small>{dateTime(payment.receivedTime)}</small></div>)}
              {refunds.map((refund) => <div className="record-row" key={refund.id}><span>退款 · 状态 {refund.status}</span><strong>{money(refund.amount, refund.currency)}</strong><small>{refund.reason}</small></div>)}
            </>
          )}
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>取消政策</h3><p>Booking 创建时绑定的版本，不读取当前政策覆盖历史。</p></div></div>
          {booking.cancellationPolicy ? (
            <>
              <p><strong>{booking.cancellationPolicy.policy.name}</strong> · v{booking.cancellationPolicy.policy.versionNo}</p>
              {booking.cancellationPolicy.bands.map((band) => <div className="policy-row" key={band.id}><span>提前 {band.minLeadDays}{band.maxLeadDays == null ? '+' : `–${band.maxLeadDays}`} 天</span><strong>退 {band.refundPercent}%</strong></div>)}
            </>
          ) : <p className="empty-state">Legacy reservation：没有绑定取消政策。</p>}
        </article>
      </div>

      {(booking.status === 0 || booking.status === 1) && !existingStayId && (
        <article className="action-panel">
          <div>
            <p className="kicker">ROOM CONTROL</p>
            <h3>{booking.status === 0 ? '确认预订并分配房间' : '重新分配房间'}</h3>
            <p>列表已经按房型、日期冲突和可售状态过滤。最终并发校验仍由后端事务完成。</p>
          </div>
          <label>
            可分配房间
            <select value={roomId} onChange={(event) => setRoomId(event.target.value)}>
              <option value="">请选择 Room ID / 房号</option>
              {assignedOptionMissing && <option value={booking.reservedRoomId!}>当前房间 {booking.reservedRoomNumber}</option>}
              {rooms.map((room) => <option value={room.id} key={room.id}>#{room.id} · 房号 {room.roomNumber} · {room.floor} 层</option>)}
            </select>
          </label>
          {booking.status === 1 && <label>调整原因<input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} /></label>}
          <div className="actions">
            {booking.status === 0 ? (
              <>
                <button className="primary-button" disabled={busy || approvalBlocker != null} onClick={() => void run(() => approveReservation(id, selectedRoom), '预订已确认，房间已分配。')}>确认并分房</button>
                <button className="danger-button" disabled={busy} onClick={() => setConfirmAction('reject')}>拒绝申请</button>
              </>
            ) : (
              <>
                <button className="primary-button" disabled={busy || !selectedRoom || selectedRoom === booking.reservedRoomId} onClick={() => setConfirmAction('assign')}>更新房间分配</button>
                {booking.reservationSource === 'STAFF_DIRECT' && !existingStayId && (
                  <button className="danger-button" disabled={busy} onClick={() => setConfirmAction('cancel')}>
                    酒店取消预订
                  </button>
                )}
              </>
            )}
          </div>
          {confirmAction === 'cancel' && (
            <div className="inline-confirm" role="group" aria-label="酒店取消预订确认">
              <p>
                确认取消这笔尚未入住的 STAFF_DIRECT 预订？后端会核对订单与 Stay 状态、释放合法库存，
                并为可退订金建立原渠道退款义务。实际退款须由财务通过正式流程处理。
              </p>
              <button type="button" onClick={() => setConfirmAction(null)}>返回</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(
                  () => cancelStaffDirectReservation(id),
                  '预订已取消；如有待退订金，请到财务工作台处理。',
                )}
              >
                确认酒店取消
              </button>
            </div>
          )}
          {confirmAction === 'reject' && (
            <div className="inline-confirm" role="group" aria-label="拒绝预订确认">
              <p>确认拒绝该预订？后端将同时建立待处理的原渠道退款义务，实际退款仍需由另一名授权员工完成。</p>
              <button type="button" onClick={() => setConfirmAction(null)}>取消</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(() => declineReservation(id), '预订已拒绝。')}
              >
                确认执行
              </button>
            </div>
          )}
          {confirmAction === 'assign' && (
            <div className="inline-confirm" role="group" aria-label="更新房间分配确认">
              <p>确认把该预订调整到所选 Room ID？</p>
              <button type="button" onClick={() => setConfirmAction(null)}>取消</button>
              <button
                type="button"
                className="primary-button"
                disabled={busy || !selectedRoom}
                onClick={() => confirmReservationAction(() => assignRoom(id, selectedRoom, reason), '房间分配已更新。')}
              >
                确认执行
              </button>
            </div>
          )}
          {booking.status === 0 && approvalBlocker && <p className="warning-banner">暂不能确认：{approvalBlocker}</p>}
          {booking.status === 1 && booking.reservationSource !== 'STAFF_DIRECT' && !existingStayId &&
            <p className="workflow-note">此预订不属于员工直订。取消须由有权的客户或正式业务入口办理。</p>}
        </article>
      )}

      {booking.status === 5 && deposit && deposit.available > 0 && (
        <article className="action-panel">
          <div>
            <p className="kicker">DEPOSIT RECONCILIATION</p>
            <h3>补建历史拒绝的退款义务</h3>
            <p>此预订已拒绝，但订金仍有可用余额。后端会重新核验原收款记录、币种及既有退款事实，不会直接标记退款成功。</p>
          </div>
          <button
            type="button"
            className="danger-button"
            disabled={busy}
            onClick={() => setConfirmAction('reject')}
          >
            核验并补建义务
          </button>
          {confirmAction === 'reject' && (
            <div className="inline-confirm" role="group" aria-label="补建退款义务确认">
              <p>确认核验历史拒绝并补建待处理退款义务？实际退款仍需走原渠道的正式流程。</p>
              <button type="button" onClick={() => setConfirmAction(null)}>取消</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(
                  () => declineReservation(id),
                  '历史拒绝的退款义务已核验并建立。',
                )}
              >
                确认执行
              </button>
            </div>
          )}
        </article>
      )}

      {booking.status === 1 && !existingStayId && !stayReadError && (
        <article className="action-panel checkin-panel">
          <div>
            <p className="kicker">ARRIVAL</p>
            <h3>办理入住</h3>
            <p>将先确认正式 Guest Registration，再由后端原子创建 Stay、实际住客、房间分配和 Folio，并转入 Reservation Deposit。</p>
          </div>
          <dl className="detail-list compact">
            <div><dt>计划入住</dt><dd>{booking.checkInDate}</dd></div>
            <div><dt>计划离店</dt><dd>{booking.checkOutDate}</dd></div>
            <div><dt>房间</dt><dd>{booking.reservedRoomNumber} · {assignedRoom ? roomStatus(assignedRoom.status) : '房态读取中'}</dd></div>
            <div><dt>住客</dt><dd>{guests.length} / 合同 {booking.guestCount}</dd></div>
            <div><dt>可用订金</dt><dd>{money(deposit?.available || 0)}</dd></div>
          </dl>
          <div className="actions">
            <button className="primary-button" disabled={busy || !checkInReady} onClick={() => setConfirmAction('checkin')}>确认登记并办理入住</button>
          </div>
          {checkInBlocker && <p className="warning-banner">暂不能入住：{checkInBlocker}</p>}
          {confirmAction === 'checkin' && (
            <div className="inline-confirm" role="group" aria-label="办理入住确认">
              <p>确认住客资料、房间和订金均已复核，并办理入住？</p>
              <button type="button" onClick={() => setConfirmAction(null)}>取消</button>
              <button
                type="button"
                className="primary-button"
                disabled={busy || !checkInReady}
                onClick={confirmCheckIn}
              >
                确认执行
              </button>
            </div>
          )}
          {assignedRoom && ![1, 2].includes(assignedRoom.status) && <p className="warning-banner">当前房态不允许入住：{roomStatus(assignedRoom.status)}</p>}
        </article>
      )}

      {existingStayId && (
        <article className="success-banner linked-stay">
          该 Reservation 已形成实际住宿，不能再从预订页重新分房或取消。
          请在 Stay 中使用正式换房或退房流程。<Link to={`/stays/${existingStayId}`}>打开 Stay #{existingStayId}</Link>
        </article>
      )}
    </section>
  )
}

function roomStatus(status: number) {
  return ({ 0: 'DISABLED', 1: 'AVAILABLE', 2: 'BOOKED', 3: 'MAINTENANCE', 4: 'OCCUPIED' } as Record<number, string>)[status] || `状态 ${status}`
}

function checkInBlockReason(
  booking: Reservation,
  guests: BookingGuest[],
  assignedRoom: AssignedRoom | null,
  hotelDate: string | null,
  guestReadError: boolean,
  stayReadError: boolean,
): string | null {
  if (stayReadError) return '关联住宿读取失败，请刷新后重试。'
  if (guestReadError) return '住客登记读取失败，请刷新后重试。'
  const primary = guests.find((entry) => entry.role === 'PRIMARY')?.guest
  if (!primary) return '尚未登记主要住客，请先完成住客登记。'
  if (!primary.firstName || !primary.lastName || !primary.nationality
    || !primary.documentType || !primary.documentNumber) {
    return '主要住客资料不完整，请补齐姓名、国籍和证件信息。'
  }
  if (guests.length > booking.guestCount) return '已登记住客超过合同人数，请先核对住客资料。'
  if (!booking.reservedRoomId) return '尚未分配具体房间，请先完成分房。'
  if (!assignedRoom) return '已分配房间读取失败，请刷新后重试。'
  if (![1, 2].includes(assignedRoom.status)) {
    return `当前房态为 ${roomStatus(assignedRoom.status)}，请先处理房态。`
  }
  if (!hotelDate) return '酒店日期读取失败，请刷新后重试。'
  if (hotelDate !== booking.checkInDate) {
    return `计划入住日为 ${booking.checkInDate}，酒店今日为 ${hotelDate}；请核对日期规则。`
  }
  return null
}

function message(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `库存或状态刚刚发生变化：${cause.message}`
    if (cause.status === 403) return '你没有执行该操作的权限。'
    if (cause.status === 404) return '该预订或关联资源不存在。'
  }
  return cause instanceof Error ? cause.message : '请求失败'
}
