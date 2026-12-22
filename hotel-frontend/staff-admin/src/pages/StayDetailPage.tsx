import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, apiFetch } from '../lib/api/client'
import { useAuth } from '../features/auth/auth-context'
import { dateTime, money } from '../features/reservation/format'
import {
  applyStayAdjustment,
  changeStayRoom,
  checkOutStay,
  getBooking,
  getRoom,
  getRoomChangeOptions,
  getStay,
  getStayActionEligibility,
  getStayAssignments,
  getStayFolio,
  getStayGuests,
  listTurnovers,
  listStayAdjustments,
  listExtensionNightlyRates,
  listFolioRefunds,
  processFolioRefund,
  recordFolioPayment,
} from '../features/stay/stay-api'
import type { Reservation, Room } from '../types/reservation'
import type {
  Folio,
  RoomChangeOptions,
  Stay,
  StayAdjustment,
  ExtensionNightlyRate,
  StayActionEligibility,
  FolioRefund,
  StayAssignment,
  StayGuest,
  TurnoverTask,
} from '../types/stay'
import { stayStatus } from '../features/stay/format'
import { stayDetailText } from '../features/stay/stay-detail-copy'
import { useLocale } from '../i18n/useLocale'

export function StayDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => stayDetailText(locale, value), [locale])
  const { session } = useAuth()
  const id = Number(useParams().id)
  const [stay, setStay] = useState<Stay | null>(null)
  const [booking, setBooking] = useState<Reservation | null>(null)
  const [guests, setGuests] = useState<StayGuest[]>([])
  const [assignments, setAssignments] = useState<StayAssignment[]>([])
  const [rooms, setRooms] = useState<Record<number, Room>>({})
  const [folio, setFolio] = useState<Folio | null>(null)
  const [turnovers, setTurnovers] = useState<TurnoverTask[]>([])
  const [adjustments, setAdjustments] = useState<StayAdjustment[]>([])
  const [extensionRates, setExtensionRates] = useState<ExtensionNightlyRate[]>([])
  const [eligibility, setEligibility] = useState<StayActionEligibility | null>(null)
  const [hotelDate, setHotelDate] = useState<string | null>(null)
  const [refunds, setRefunds] = useState<FolioRefund[]>([])
  const [refundReason, setRefundReason] = useState('')
  const [roomChangeOptions, setRoomChangeOptions] = useState<RoomChangeOptions | null>(null)
  const [operation, setOperation] = useState<'ROOM_CHANGE' | 'EXTENSION' | 'EARLY' | 'LATE' | null>(null)
  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [newEnd, setNewEnd] = useState('')
  const [adjustmentReason, setAdjustmentReason] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('CREDIT_CARD')
  const [referenceNo, setReferenceNo] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const current = await getStay(id)
      const [bookingResult, guestResult, assignmentResult, folioResult, adjustmentResult, rateResult] = await Promise.all([
        getBooking(current.bookingId),
        getStayGuests(id),
        getStayAssignments(id),
        getStayFolio(id),
        listStayAdjustments(id),
        listExtensionNightlyRates(id),
      ])
      const [eligibilityResult, refundResult, timeResult] = await Promise.all([
        current.status === 1 ? getStayActionEligibility(id) : Promise.resolve(null),
        bookingResult.userId == null || bookingResult.reservationSource === 'WALK_IN'
          ? Promise.resolve([])
          : listFolioRefunds(folioResult.id),
        apiFetch<{ hotelDate: string }>('/api/admin/time-context'),
      ])
      const optionResult = current.status === 1 ? await getRoomChangeOptions(id) : null
      const roomPairs = await Promise.all(assignmentResult.map(async (assignment) => [
        assignment.roomId,
        await getRoom(assignment.roomId),
      ] as const))
      const turnoverPages = await Promise.all(
        [...new Set(assignmentResult.map((assignment) => assignment.roomId))].map(listTurnovers),
      )
      setStay(current)
      setBooking(bookingResult)
      setGuests(guestResult)
      setAssignments(assignmentResult)
      setRooms(Object.fromEntries(roomPairs))
      setFolio(folioResult)
      setAdjustments(adjustmentResult)
      setExtensionRates(rateResult)
      setEligibility(eligibilityResult)
      setHotelDate(timeResult.hotelDate)
      setRefunds(refundResult)
      setRoomChangeOptions(optionResult)
      setTurnovers(turnoverPages.flatMap((page) => page.items).filter((task) => task.stayId === id))
    } catch (cause) {
      setError(message(cause, l))
    } finally {
      setLoading(false)
    }
  }, [id, l])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const currentAssignment = useMemo(
    () => assignments.find((assignment) => assignment.endTime == null) ?? null,
    [assignments],
  )
  const currentRoom = currentAssignment ? rooms[currentAssignment.roomId] : null
  const balance = Number(folio?.balanceAmount ?? 0)
  const effectiveEnd = eligibility?.effectiveCheckOutDate ?? booking?.checkOutDate ?? ''
  const checkoutDateGuidance = hotelDate && effectiveEnd && hotelDate !== effectiveEnd
    ? locale === 'en'
      ? `Hotel date: ${hotelDate}; effective checkout: ${effectiveEnd}. Review stay adjustments before checkout. The server makes the final decision.`
      : `酒店今日为 ${hotelDate}，有效离店日为 ${effectiveEnd}。通常需要先办理入住调整；若已按晚间续住规则加收房费，最终仍由后端判定。`
    : null
  const canEarlyCheckout = eligibility?.canEarlyCheckout ?? false
  const canLateCheckout = eligibility?.canLateCheckout ?? false
  const pendingRefund = refunds.find((refund) => refund.status === 'PENDING')
  const canConfirmRefund = session?.roles.some((role) =>
    ['FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role)) ?? false

  async function checkout() {
    if (!stay) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await checkOutStay(stay.id)
      setNotice(l('退房完成：Stay 已结束，房间进入 MAINTENANCE，并已创建 Turnover。'))
      await load()
    } catch (cause) {
      setError(message(cause, l))
    } finally {
      setBusy(false)
    }
  }

  async function changeRoom() {
    if (!stay || !selectedRoomId || !adjustmentReason.trim()) return
    await runOperation(
      () => changeStayRoom(stay.id, Number(selectedRoomId), adjustmentReason),
      l('换房完成：旧房进入 MAINTENANCE 并创建 Turnover；新房已建立 Assignment 并变为 OCCUPIED。'),
    )
  }

  async function adjustStay(type: 'EXTENSION' | 'EARLY_CHECKOUT' | 'LATE_CHECKOUT') {
    if (!stay || !adjustmentReason.trim() || (type === 'EXTENSION' && !newEnd)) return
    await runOperation(
      () => applyStayAdjustment(stay.id, type, adjustmentReason, newEnd),
      type === 'EXTENSION'
        ? l('延住已登记，新增锁定房价已进入 Folio。')
        : type === 'EARLY_CHECKOUT'
          ? l('提前退房调整已登记；请复核 Folio 后办理正式退房。')
          : l('晚退调整已登记；相关费用以后端 Folio 结果为准。'),
    )
  }

  async function runOperation(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
      setOperation(null)
      setSelectedRoomId('')
      setNewEnd('')
      setAdjustmentReason('')
      await load()
    } catch (cause) {
      setError(message(cause, l))
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function settleBalance() {
    if (!folio || balance <= 0) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await recordFolioPayment(folio.id, balance, paymentMethod, referenceNo)
      setNotice(l('付款已由后端记入 Folio，请复核余额后再退房。'))
      await load()
    } catch (cause) {
      setError(message(cause, l))
    } finally {
      setBusy(false)
    }
  }

  async function confirmRefund() {
    if (!folio || !pendingRefund || !refundReason.trim() || busy) return
    await runOperation(
      () => processFolioRefund(folio.id, pendingRefund.id, refundReason),
      l('退款已由后端确认并计入客户钱包，请复核 Folio 余额。'),
    )
  }

  if (!Number.isInteger(id) || id <= 0) return <p className="error-banner">{l('Stay ID 无效')}</p>
  if (loading && !stay) return <p className="state-card">{l('正在读取住宿与账务资料…')}</p>
  if (!stay || !booking || !folio) return <p className="error-banner">{error || l('住宿资料不存在')}</p>

  return (
    <section>
      <Link className="back-link" to="/stays">{l('← 返回住宿列表')}</Link>
      <div className="page-heading">
        <div>
          <p className="kicker">STAY #{stay.id}</p>
          <h2>{guests[0] ? `${guests[0].firstName} ${guests[0].lastName}` : booking.bookerName || l('实际住客')}</h2>
          <p>Booking #{booking.id} · {currentRoom ? `${l('房间')} ${currentRoom.roomNumber}` : l('房间已释放')}</p>
        </div>
        <span className={`stay-badge stay-${stay.status}`}>{stayStatus(stay.status, locale)}</span>
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{notice}</p>}

      <div className="summary-grid">
        <article className="summary-card"><span>{l('实际入住')}</span><strong>{dateTime(stay.actualCheckInTime, locale)}</strong><small>{l('计划')} {booking.checkInDate}</small></article>
        <article className="summary-card"><span>{l('当前房间')}</span><strong>{currentRoom?.roomNumber || l('已结束')}</strong><small>{currentRoom ? roomStatus(currentRoom.status, locale) : l('Assignment 已关闭')}</small></article>
        <article className="summary-card"><span>{l('Folio 总额')}</span><strong>{money(folio.totalAmount, folio.currency, locale)}</strong><small>{l('Booking 合同价')} {money(booking.totalPrice, folio.currency, locale)}</small></article>
        <article className="summary-card"><span>{l('待结余额')}</span><strong>{money(balance, folio.currency, locale)}</strong><small>{stay.status !== 1 ? l('住宿已结束') : balance === 0 ? l('可以尝试退房') : l('必须先结清')}</small></article>
      </div>

      {stay.status === 1 && (
        <article className="panel stay-operations">
          <div className="panel-heading">
            <div>
              <h3>{l('在住操作')}</h3>
              <p>{l('营业日')} {eligibility?.businessDate ?? '—'} · {l('酒店日期')} {eligibility?.hotelDate ?? '—'} · {l('当前有效离店日')} {effectiveEnd}. {l('后端在提交时重新校验。')}</p>
            </div>
          </div>
          <div className="operation-tabs">
            <button type="button" className={operation === 'ROOM_CHANGE' ? 'primary-button' : ''} onClick={() => setOperation('ROOM_CHANGE')}>{l('换房')}</button>
            <button type="button" className={operation === 'EXTENSION' ? 'primary-button' : ''} onClick={() => setOperation('EXTENSION')}>{l('延住')}</button>
            <button type="button" className={operation === 'EARLY' ? 'primary-button' : ''} onClick={() => setOperation('EARLY')}>{l('提前退房')}</button>
            <button type="button" className={operation === 'LATE' ? 'primary-button' : ''} onClick={() => setOperation('LATE')}>{l('晚退登记')}</button>
          </div>

          {operation === 'ROOM_CHANGE' && roomChangeOptions && (
            <div className="operation-form">
              <div className="operation-context">
                <span>{l('当前房间')} <strong>{currentRoom?.roomNumber}</strong></span>
                <span>{l('剩余日期')} <strong>{roomChangeOptions.remainingFrom} → {roomChangeOptions.effectiveCheckOutDate}</strong></span>
              </div>
              <label>
                {l('新房间')}
                <select value={selectedRoomId} onChange={(event) => setSelectedRoomId(event.target.value)}>
                  <option value="">{l('请选择后端确认可用的房间')}</option>
                  {roomChangeOptions.rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.roomNumber} · {room.roomTypeName} · {room.floor} {l('层')} · {roomStatus(room.status, locale)}
                    </option>
                  ))}
                </select>
              </label>
              {roomChangeOptions.rooms.length === 0 && <p className="warning-banner">{l('当前剩余日期没有可换入的房间。')}</p>}
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l('例如：设施故障、住客合理要求')} />
              <ActionConfirm
                label={l('确认换房')}
                message={l('提交后旧房会关闭 Assignment、进入 MAINTENANCE 并创建 Turnover；新房将变为 OCCUPIED。')}
                disabled={busy || !selectedRoomId || !adjustmentReason.trim()}
                onConfirm={() => void changeRoom()}
              />
            </div>
          )}

          {operation === 'EXTENSION' && (
            <div className="operation-form">
              <div className="operation-context"><span>{l('当前有效离店日')} <strong>{effectiveEnd}</strong></span></div>
              {eligibility?.extensionReason && <p className="warning-banner">{eligibility.extensionReason}</p>}
              <label>
                {l('新离店日')}
                <input type="date" min={nextDate(effectiveEnd)} max={nextDate(effectiveEnd)} value={newEnd} onChange={(event) => setNewEnd(event.target.value)} />
              </label>
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l('记录住客延住原因')} />
              <p className="workflow-note">{l('确认住客已提出并同意本次仅增加一晚。后端会检查房间冲突，按此次确认时的报价锁定这一晚并写入 Folio；该晚完成后的夜审才确认收入，原 Booking 合同价格不变。')}</p>
              <ActionConfirm
                label={l('确认延住')}
                message={l('已与住客确认新增这一晚的房价和离店日？提交后由后端原子记录调整、锁定价格及 Folio 房费。')}
                disabled={busy || !eligibility?.canExtend || newEnd !== nextDate(effectiveEnd) || !adjustmentReason.trim()}
                onConfirm={() => void adjustStay('EXTENSION')}
              />
            </div>
          )}

          {operation === 'EARLY' && (
            <div className="operation-form">
              <div className="operation-context">
                <span>{l('原有效离店日')} <strong>{effectiveEnd}</strong></span>
                <span>{l('酒店日期')} <strong>{eligibility?.hotelDate ?? '—'}</strong></span>
              </div>
              {!canEarlyCheckout && <p className="warning-banner">{eligibility?.earlyCheckoutReason ?? l('当前不可办理提前退房')}</p>}
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l('记录提前离店原因')} />
              <p className="workflow-note">{l('后端将生成未住宿夜晚的 Folio reversal；完成调整后仍需复核余额并正式 Checkout。')}</p>
              <ActionConfirm
                label={l('确认提前退房调整')}
                message={l('仅登记提前离店及账务调整，不会直接关闭 Stay 或释放房间。')}
                disabled={busy || !canEarlyCheckout || !adjustmentReason.trim()}
                onConfirm={() => void adjustStay('EARLY_CHECKOUT')}
              />
            </div>
          )}

          {operation === 'LATE' && (
            <div className="operation-form">
              <div className="operation-context"><span>{l('有效离店日')} <strong>{effectiveEnd}</strong></span></div>
              {!canLateCheckout && <p className="warning-banner">{eligibility?.lateCheckoutReason ?? l('当前不可登记晚退')}</p>}
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l('记录晚退原因')} />
              <p className="workflow-note">{l('后端根据酒店时间、下一位住客冲突和锁定房价决定是否收费；不会静默修改日期。')}</p>
              <ActionConfirm
                label={l('确认晚退登记')}
                message={l('确认登记晚退？后端将按当前规则决定费用及冲突提示。')}
                disabled={busy || !canLateCheckout || !adjustmentReason.trim()}
                onConfirm={() => void adjustStay('LATE_CHECKOUT')}
              />
            </div>
          )}
        </article>
      )}

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>{l('实际住客')}</h3><p>{l('入住时冻结到 Stay 的住客关系')}</p></div></div>
          {guests.map((guest) => (
            <div className="guest-row" key={guest.id}>
              <strong>{guest.firstName} {guest.lastName}</strong>
              <span>{guest.role}</span>
            </div>
          ))}
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>{l('住宿状态')}</h3><p>{l('实际住宿事实，不读取 Booking 状态代替')}</p></div></div>
          <dl className="detail-list compact">
            <div><dt>{l('计划日期')}</dt><dd>{booking.checkInDate} → {booking.checkOutDate}</dd></div>
            <div><dt>{l('实际入住')}</dt><dd>{dateTime(stay.actualCheckInTime, locale)}</dd></div>
            <div><dt>{l('实际退房')}</dt><dd>{dateTime(stay.actualCheckOutTime, locale)}</dd></div>
            <div><dt>{l('住客人数')}</dt><dd>{guests.length} / {l('合同')} {booking.guestCount}</dd></div>
          </dl>
        </article>
      </div>

      <article className="panel">
        <div className="panel-heading"><div><h3>{l('房间分配历史')}</h3><p>{l('当前与历史 StayRoomAssignment')}</p></div></div>
        <div className="responsive-table">
          <table className="compact-table">
            <thead><tr><th>{l('房间')}</th><th>{l('类型')}</th><th>{l('开始')}</th><th>{l('结束')}</th><th>{l('原因')}</th><th>{l('房态')}</th></tr></thead>
            <tbody>
              {assignments.map((assignment) => {
                const room = rooms[assignment.roomId]
                return (
                  <tr key={assignment.id}>
                    <td><strong>{room?.roomNumber || `Room #${assignment.roomId}`}</strong></td>
                    <td>{assignment.assignmentType}</td>
                    <td>{dateTime(assignment.startTime, locale)}</td>
                    <td>{dateTime(assignment.endTime, locale)}</td>
                    <td>{assignment.changeReason || '—'}</td>
                    <td>{room ? roomStatus(room.status, locale) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </article>

      <article className="panel">
        <div className="panel-heading"><div><h3>{l('入住调整记录')}</h3><p>{l('延住、提前离店与晚退均保留独立事实；Booking 合同保持不变。')}</p></div></div>
        {adjustments.length === 0 ? <p className="empty-state">{l('当前没有入住期间调整。')}</p> : (
          <div className="responsive-table">
            <table className="compact-table">
              <thead><tr><th>{l('类型')}</th><th>{l('有效日期')}</th><th>{l('原因')}</th><th>{l('费用依据')}</th><th>{l('操作时间')}</th></tr></thead>
              <tbody>
                {adjustments.map((adjustment) => (
                  <tr key={adjustment.id}>
                    <td><strong>{adjustmentType(adjustment.adjustmentType, locale)}</strong></td>
                    <td>{adjustment.oldEnd} → {adjustment.newEnd}</td>
                    <td>{adjustment.reason}<small>{adjustment.operationalNotice}</small></td>
                    <td>
                      {adjustment.adjustmentType === 1
                        ? extensionRates.filter((rate) => rate.adjustmentId === adjustment.id).map((rate) => (
                          <div key={rate.id}>
                            <strong>{rate.stayDate} · {money(rate.rateAmount, rate.currency, locale)}</strong>
                            <small>{rate.rateSource}</small>
                            {rate.dynamicPolicyVersion != null && <small>{l('动态定价 V')}{rate.dynamicPolicyVersion}</small>}
                            {rate.manualOverrideId != null && (
                              <small>{l('人工覆盖 #')}{rate.manualOverrideId} · {rate.manualOverrideType} {rate.manualOverrideValue} · {rate.manualOverrideReason} · {l('操作人 #')}{rate.manualOverrideOperatorId}</small>
                            )}
                            {rate.dynamicPolicyId == null && rate.manualOverrideId == null
                              && (rate.rateSource.startsWith('DYNAMIC') || rate.rateSource.startsWith('MANUAL'))
                              && <small>{l('历史记录：详细定价来源未保存')}</small>}
                          </div>
                        ))
                        : adjustment.lockedRate == null
                          ? l('以 Folio 明细为准')
                          : `${money(adjustment.lockedRate, folio.currency, locale)} · ${adjustment.rateSource}`}
                    </td>
                    <td>{dateTime(adjustment.effectiveTime, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <article className="panel">
        <div className="panel-heading">
          <div><h3>Folio #{folio.id}</h3><p>{l('Stay 实际账务；不使用 Booking.totalPrice 代替。')}</p></div>
          <strong>{folioStatus(folio.status, locale)}</strong>
        </div>
        <div className="folio-totals">
          <span>{l('消费')} <strong>{money(folio.totalAmount, folio.currency, locale)}</strong></span>
          <span>{l('已付')} <strong>{money(folio.paidAmount, folio.currency, locale)}</strong></span>
          <span>{l('已退')} <strong>{money(folio.refundedAmount, folio.currency, locale)}</strong></span>
          <span>{l('转 AR')} <strong>{money(folio.arTransferredAmount, folio.currency, locale)}</strong></span>
          <span>{l('余额')} <strong>{money(balance, folio.currency, locale)}</strong></span>
        </div>
        <div className="responsive-table">
          <table className="compact-table">
            <thead><tr><th>{l('服务日')}</th><th>{l('项目')}</th><th>{l('说明')}</th><th>{l('数量')}</th><th>{l('金额')}</th><th>{l('来源')}</th></tr></thead>
            <tbody>
              {folio.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.businessDate}</td><td>{item.itemType}</td><td>{item.description}</td>
                  <td>{item.quantity}</td><td>{money(item.amount, folio.currency, locale)}</td><td>{item.sourceType || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {folio.payments.length > 0 && (
          <div className="payment-list">
            <h4>{l('付款记录')}</h4>
            {folio.payments.map((payment) => (
              <div className="record-row" key={payment.id}>
                <span>{payment.paymentMethod}<small>{payment.referenceNo || payment.status}</small></span>
                <strong>{money(payment.amount, folio.currency, locale)}</strong>
                <small>{dateTime(payment.paidTime, locale)}</small>
              </div>
            ))}
          </div>
        )}
      </article>

      {stay.status === 1 && balance > 0 && (
        <article className="action-panel checkout-blocker">
          <div><p className="kicker">CHECKOUT BLOCKED</p><h3>{l('Folio 尚未结清')}</h3><p>{l('后端会拒绝退房。请记录现实中已经成功的付款；现金付款还要求当前员工有 active Cashier Shift。')}</p></div>
          <label>{l('付款方式')}<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>CREDIT_CARD</option><option>DEBIT_CARD</option><option>ONLINE</option><option>OTHER</option><option>CASH</option></select></label>
          <label>{l('外部参考号')}<input value={referenceNo} onChange={(event) => setReferenceNo(event.target.value)} maxLength={100} placeholder={l('收据号 / provider reference')} /></label>
          <div className="actions"><button className="primary-button" disabled={busy} onClick={() => void settleBalance()}>{l('记录已成功付款')} {money(balance, folio.currency, locale)}</button></div>
        </article>
      )}

      {stay.status === 1 && balance < 0 && (
        <article className="action-panel checkout-blocker">
          <div>
            <p className="kicker">FOLIO CREDIT</p>
            <h3>{l('待退款')} {money(-balance, folio.currency, locale)}</h3>
            <p>{l('后端仅支持退至预订客户的钱包。客户需在账户账单中申请，再由财务或经理确认；未确认的退款会阻止退房。')}</p>
          </div>
          {booking.userId == null || booking.reservationSource === 'WALK_IN' ? (
            <p className="warning-banner">{l('此 Booking 没有关联客户钱包，现有 Folio 退款流程无法处理该余额；需要合法的其他退款渠道。')}</p>
          ) : (
            <>
              {pendingRefund ? (
                <div className="actions">
                  <span>{l('退款 #')}{pendingRefund.id} · {pendingRefund.status} · {pendingRefund.destination} · {money(pendingRefund.amount, pendingRefund.currency, locale)}</span>
                  {canConfirmRefund && (
                    <>
                      <label>{l('审核原因')}<textarea value={refundReason} onChange={(event) => setRefundReason(event.target.value)} maxLength={255} /></label>
                      <ActionConfirm label={l('确认钱包退款')} message={l('确认这笔 Folio 退款并计入客户钱包？')} disabled={busy || !refundReason.trim()} onConfirm={() => void confirmRefund()} />
                    </>
                  )}
                </div>
              ) : (
                <p className="workflow-note">{l('等待预订客户在客户账户账单中提交钱包退款申请。刷新页面可查看申请状态。')}</p>
              )}
            </>
          )}
        </article>
      )}

      {refunds.length > 0 && (
        <article className="panel">
          <h3>{l('退款记录')}</h3>
          {refunds.map((refund) => (
            <div className="record-row" key={refund.id}>
              <span>#{refund.id} · {refund.destination}<small>{refund.reason}</small></span>
              <strong>{refund.status} · {money(refund.amount, refund.currency, locale)}</strong>
              <small>{dateTime(refund.processedTime ?? refund.createTime, locale)}</small>
            </div>
          ))}
        </article>
      )}

      {stay.status === 1 && balance === 0 && (
        <article className="action-panel">
          <div><p className="kicker">DEPARTURE</p><h3>{l('办理退房')}</h3><p>{l('后端将再次核验日期、房间和账务。成功后房间进入 MAINTENANCE，并创建 Turnover；不会自动变为 AVAILABLE。')}</p></div>
          {checkoutDateGuidance && <p className="warning-banner">{l('请先核对离店日期：')}{checkoutDateGuidance}</p>}
          <div className="actions">
            <ActionConfirm
              label={l('确认退房')}
              message={locale === 'en'
                ? `Check out room ${currentRoom?.roomNumber || ''}? The room will enter maintenance.`
                : `确认办理房间 ${currentRoom?.roomNumber || ''} 退房？退房后房间将进入 MAINTENANCE。`}
              tone="danger"
              disabled={busy}
              onConfirm={() => void checkout()}
            />
          </div>
        </article>
      )}

      {stay.status === 2 && (
        <article className="panel turnover-panel">
          <div className="panel-heading">
            <div><h3>{l('退房与房务衔接')}</h3><p>{l('房间保持 MAINTENANCE，等待清洁、检查及人工放房。')}</p></div>
            {assignments[0] && <Link to={`/housekeeping?roomId=${assignments[0].roomId}`}>{l('查看客房清洁任务 →')}</Link>}
          </div>
          {turnovers.length === 0 ? <p className="warning-banner">{l('尚未读取到 Turnover，请刷新或检查房务任务。')}</p> : turnovers.map((task) => (
            <div className="record-row" key={task.id}>
              <span>{l('房间')} {rooms[task.roomId]?.roomNumber || `#${task.roomId}`}<small>Turnover #{task.id} · Task #{task.taskId}</small></span>
              <strong>{turnoverStatus(task.status, locale)}</strong>
              <small>{dateTime(task.createTime, locale)}</small>
            </div>
          ))}
        </article>
      )}
    </section>
  )
}

function folioStatus(status: number, locale: 'zh-CN' | 'en') {
  const labels = locale === 'en'
    ? { 0: 'Pending', 1: 'Completed', 2: 'Refund pending' }
    : { 0: '待处理', 1: '已完成', 2: '待退款' }
  return (labels as Record<number, string>)[status] || `${locale === 'en' ? 'Status' : '状态'} ${status}`
}

function roomStatus(status: number, locale: 'zh-CN' | 'en') {
  const labels = locale === 'en'
    ? { 0: 'Disabled', 1: 'Available', 2: 'Booked', 3: 'Maintenance', 4: 'Occupied' }
    : { 0: '停用', 1: '可售', 2: '已预订', 3: '维修中', 4: '已入住' }
  return (labels as Record<number, string>)[status] || `${locale === 'en' ? 'Status' : '状态'} ${status}`
}

function turnoverStatus(status: number, locale: 'zh-CN' | 'en') {
  const labels = locale === 'en'
    ? { 0: 'Unclaimed', 1: 'In progress', 2: 'Completed' }
    : { 0: '待认领', 1: '处理中', 2: '已完成' }
  return (labels as Record<number, string>)[status] || `${locale === 'en' ? 'Status' : '状态'} ${status}`
}

function adjustmentType(type: number, locale: 'zh-CN' | 'en') {
  const labels = locale === 'en'
    ? { 1: 'Extension', 2: 'Early checkout', 3: 'Late checkout' }
    : { 1: '延住', 2: '提前退房', 3: '晚退' }
  return (labels as Record<number, string>)[type] || `${locale === 'en' ? 'Adjustment' : '调整'} ${type}`
}

function nextDate(date: string) {
  if (!date) return undefined
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + 1)
  return value.toISOString().slice(0, 10)
}

function ReasonField({ value, onChange, placeholder }: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const { locale } = useLocale()
  const l = (value: string) => stayDetailText(locale, value)
  return (
    <label>
      {l('原因 / 备注')}
      <textarea value={value} onChange={(event) => onChange(event.target.value)} maxLength={255} placeholder={placeholder} />
    </label>
  )
}

function ActionConfirm({ label, message: confirmation, onConfirm, disabled, tone = 'primary' }: {
  label: string
  message: string
  onConfirm: () => void
  disabled: boolean
  tone?: 'primary' | 'danger'
}) {
  const { locale } = useLocale()
  const l = (value: string) => stayDetailText(locale, value)
  const [open, setOpen] = useState(false)

  function confirm() {
    setOpen(false)
    onConfirm()
  }

  return (
    <div className="action-confirm">
      <button
        type="button"
        className={tone === 'danger' ? 'danger-button' : 'primary-button'}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open && (
        <div className="inline-confirm" role="group" aria-label={label}>
          <p>{confirmation}</p>
          <button type="button" onClick={() => setOpen(false)}>{l('取消')}</button>
          <button
            type="button"
            className={tone === 'danger' ? 'danger-button' : 'primary-button'}
            disabled={disabled}
            onClick={confirm}
          >
            {l('确认执行')}
          </button>
        </div>
      )}
    </div>
  )
}

function message(cause: unknown, l: (text: string) => string) {
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `${l('状态已被其他员工更新：')}${cause.message}`
    if (cause.status === 403) return l('你没有执行该操作的权限。')
    if (cause.status === 404) return l('住宿或关联资源不存在。')
  }
  if (cause instanceof Error && cause.message.includes('Explicit Early Checkout')) {
    return l('当前酒店日期与有效离店日不一致；请核对营业日和入住调整后再退房。')
  }
  if (cause instanceof Error && cause.message.includes('Extension conflicts')) {
    return l('延住日期与该房间未来预订冲突。请先换房，再提交延住。')
  }
  return cause instanceof Error ? cause.message : l('请求失败')
}
