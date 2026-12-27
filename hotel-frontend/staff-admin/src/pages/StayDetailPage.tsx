import { i18next } from '../i18n/instance'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, apiFetch } from '../lib/api/client'
import { useAuth } from '../features/auth/auth-context'
import { dateTime, money } from '../features/reservation/format'
import { folioItemDescriptionLabel, folioItemLabel, folioStatusLabel, fundingSourceLabel, guestRoleLabel, paymentStatusLabel } from '../i18n/business-labels'
import {
  applyStayAdjustment,
  changeStayRoom,
  checkOutStay,
  createFolioRefund,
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
import { useLocale } from '../i18n/useLocale'
import { roomStatusLabel } from '../features/front-desk/room-status'

export function StayDetailPage() {
  const { locale } = useLocale()
  const l = useCallback((value: string) => i18next.t(value, { ns: 'features.stay.stay_detail_copy', lng: locale }), [locale])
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
  const [refundRequestReason, setRefundRequestReason] = useState('')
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
    ? i18next.t('stay.checkoutDateGuidance', {
      ns: 'common', lng: locale, hotelDate, effectiveEnd,
    })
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
      setNotice(l("stay.checkoutCompletedNotice"))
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
      l("stay.roomChangeCompletedNotice"),
    )
  }

  async function adjustStay(type: 'EXTENSION' | 'EARLY_CHECKOUT' | 'LATE_CHECKOUT') {
    if (!stay || !adjustmentReason.trim() || (type === 'EXTENSION' && !newEnd)) return
    await runOperation(
      () => applyStayAdjustment(stay.id, type, adjustmentReason, newEnd),
      type === 'EXTENSION'
        ? l("copy.extension.recorded.the.locked.nightly.charge.was.added.to.the.folio")
        : type === 'EARLY_CHECKOUT'
          ? l("copy.early.checkout.adjustment.recorded.review.the.folio.before.checkout")
          : l("copy.late.checkout.adjustment.recorded.review.any.charges.in.the.folio"),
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
      setNotice(l("copy.payment.recorded.in.the.folio.review.the.balance.before.checkout"))
      await load()
    } catch (cause) {
      setError(message(cause, l))
    } finally {
      setBusy(false)
    }
  }

  async function requestRefund() {
    if (!folio || balance >= 0 || !refundRequestReason.trim() || busy) return
    await runOperation(
      () => createFolioRefund(folio.id, Number((-balance).toFixed(2)), refundRequestReason),
      l("stay.walletRefundRequestedNotice"),
    )
    setRefundRequestReason('')
  }

  async function confirmRefund() {
    if (!folio || !pendingRefund || !refundReason.trim() || busy) return
    await runOperation(
      () => processFolioRefund(folio.id, pendingRefund.id, refundReason),
      l("stay.walletRefundCompletedNotice"),
    )
  }

  if (!Number.isInteger(id) || id <= 0) return <p className="error-banner">{l("copy.invalid.stay.id")}</p>
  if (loading && !stay) return <p className="state-card">{l("copy.loading.stay.and.folio.details")}</p>
  if (!stay || !booking || !folio) return <p className="error-banner">{error || l("copy.stay.details.not.found")}</p>

  return (
    <section>
      <Link className="back-link" to="/stays">{l("copy.back.to.stays")}</Link>
      <div className="page-heading">
        <div>
          <p className="kicker">{i18next.t('label.stay', { ns: 'common', lng: locale })} #{stay.id}</p>
          <h2>{guests[0] ? `${guests[0].firstName} ${guests[0].lastName}` : booking.bookerName || l("copy.registered.guests")}</h2>
          <p>{i18next.t('label.booking', { ns: 'common', lng: locale })} #{booking.id} · {currentRoom ? `${l("copy.room")} ${currentRoom.roomNumber}` : l("copy.room.released")}</p>
        </div>
        <span className={`stay-badge stay-${stay.status}`}>{stayStatus(stay.status, locale)}</span>
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{notice}</p>}

      <div className="summary-grid">
        <article className="summary-card"><span>{l("copy.actual.check.in")}</span><strong>{dateTime(stay.actualCheckInTime, locale)}</strong><small>{l("copy.planned")} {booking.checkInDate}</small></article>
        <article className="summary-card"><span>{l("copy.current.room")}</span><strong>{currentRoom?.roomNumber || l("copy.ended")}</strong><small>{currentRoom ? roomStatus(currentRoom.status, locale) : l("copy.assignment.closed")}</small></article>
        <article className="summary-card"><span>{l("copy.folio.total")}</span><strong>{money(folio.totalAmount, folio.currency, locale)}</strong><small>{l("copy.booking.contract.price")} {money(booking.totalPrice, folio.currency, locale)}</small></article>
        <article className="summary-card"><span>{l("copy.outstanding.balance")}</span><strong>{money(balance, folio.currency, locale)}</strong><small>{stay.status !== 1 ? l("copy.stay.ended") : balance === 0 ? l("copy.ready.for.checkout.review") : l("copy.settle.the.folio.first")}</small></article>
      </div>

      {stay.status === 1 && (
        <article className="panel stay-operations">
          <div className="panel-heading">
            <div>
              <h3>{l("copy.in.house.actions")}</h3>
              <p>{l("copy.business.date")} {eligibility?.businessDate ?? '—'} · {l("copy.hotel.date")} {eligibility?.hotelDate ?? '—'} · {l("copy.current.effective.checkout.date")} {effectiveEnd}. {l("copy.the.server.checks.again.on.submission")}</p>
            </div>
          </div>
          <div className="operation-tabs">
            <button type="button" className={operation === 'ROOM_CHANGE' ? 'primary-button' : ''} onClick={() => setOperation('ROOM_CHANGE')}>{l("copy.change.room")}</button>
            <button type="button" className={operation === 'EXTENSION' ? 'primary-button' : ''} onClick={() => setOperation('EXTENSION')}>{l("copy.extend.stay")}</button>
            <button type="button" className={operation === 'EARLY' ? 'primary-button' : ''} onClick={() => setOperation('EARLY')}>{l("copy.early.checkout")}</button>
            <button type="button" className={operation === 'LATE' ? 'primary-button' : ''} onClick={() => setOperation('LATE')}>{l("copy.late.checkout.registration")}</button>
          </div>

          {operation === 'ROOM_CHANGE' && roomChangeOptions && (
            <div className="operation-form">
              <div className="operation-context">
                <span>{l("copy.current.room")} <strong>{currentRoom?.roomNumber}</strong></span>
                <span>{l("copy.remaining.dates")} <strong>{roomChangeOptions.remainingFrom} → {roomChangeOptions.effectiveCheckOutDate}</strong></span>
              </div>
              <label>
                {l("copy.new.room")}
                <select value={selectedRoomId} onChange={(event) => setSelectedRoomId(event.target.value)}>
                  <option value="">{l("copy.select.an.available.room")}</option>
                  {roomChangeOptions.rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.roomNumber} · {room.roomTypeName} · {room.floor} {l("copy.floor")} · {roomStatus(room.status, locale)}
                    </option>
                  ))}
                </select>
              </label>
              {roomChangeOptions.rooms.length === 0 && <p className="warning-banner">{l("copy.no.room.is.available.for.the.remaining.dates")}</p>}
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l("copy.for.example.a.facility.issue.or.guest.request")} />
              <ActionConfirm
                label={l("copy.confirm.room.change")}
                message={l("stay.roomChangeConfirmation")}
                disabled={busy || !selectedRoomId || !adjustmentReason.trim()}
                onConfirm={() => void changeRoom()}
              />
            </div>
          )}

          {operation === 'EXTENSION' && (
            <div className="operation-form">
              <div className="operation-context"><span>{l("copy.current.effective.checkout.date")} <strong>{effectiveEnd}</strong></span></div>
              {eligibility?.extensionReason && <p className="warning-banner">{eligibility.extensionReason}</p>}
              <label>
                {l("copy.new.checkout.date")}
                <input type="date" min={nextDate(effectiveEnd)} max={nextDate(effectiveEnd)} value={newEnd} onChange={(event) => setNewEnd(event.target.value)} />
              </label>
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l("copy.record.the.reason.for.extension")} />
              <p className="workflow-note">{l("copy.oneNightExtensionConfirmation")}</p>
              <ActionConfirm
                label={l("copy.confirm.extension")}
                message={l("copy.extensionPriceConsent")}
                disabled={busy || !eligibility?.canExtend || newEnd !== nextDate(effectiveEnd) || !adjustmentReason.trim()}
                onConfirm={() => void adjustStay('EXTENSION')}
              />
            </div>
          )}

          {operation === 'EARLY' && (
            <div className="operation-form">
              <div className="operation-context">
                <span>{l("copy.previous.effective.checkout.date")} <strong>{effectiveEnd}</strong></span>
                <span>{l("copy.hotel.date")} <strong>{eligibility?.hotelDate ?? '—'}</strong></span>
              </div>
              {!canEarlyCheckout && <p className="warning-banner">{eligibility?.earlyCheckoutReason ?? l("copy.early.checkout.is.currently.unavailable")}</p>}
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l("copy.record.the.reason.for.early.departure")} />
              <p className="workflow-note">{l("stay.earlyDepartureFolioGuidance")}</p>
              <ActionConfirm
                label={l("copy.confirm.early.checkout.adjustment")}
                message={l("stay.earlyDepartureConfirmation")}
                disabled={busy || !canEarlyCheckout || !adjustmentReason.trim()}
                onConfirm={() => void adjustStay('EARLY_CHECKOUT')}
              />
            </div>
          )}

          {operation === 'LATE' && (
            <div className="operation-form">
              <div className="operation-context"><span>{l("copy.effective.checkout.date")} <strong>{effectiveEnd}</strong></span></div>
              {!canLateCheckout && <p className="warning-banner">{eligibility?.lateCheckoutReason ?? l("copy.late.checkout.is.currently.unavailable")}</p>}
              <ReasonField value={adjustmentReason} onChange={setAdjustmentReason} placeholder={l("copy.record.the.reason.for.late.checkout")} />
              <p className="workflow-note">{l("copy.extensionServerChecks")}</p>
              <ActionConfirm
                label={l("copy.confirm.late.checkout")}
                message={l("stay.lateCheckoutConfirmation")}
                disabled={busy || !canLateCheckout || !adjustmentReason.trim()}
                onConfirm={() => void adjustStay('LATE_CHECKOUT')}
              />
            </div>
          )}
        </article>
      )}

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>{l("copy.registered.guests")}</h3><p>{l("copy.guest.records.captured.at.check.in")}</p></div></div>
          {guests.map((guest) => (
            <div className="guest-row" key={guest.id}>
              <strong>{guest.firstName} {guest.lastName}</strong>
              <span>{guestRoleLabel(guest.role, locale)}</span>
            </div>
          ))}
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>{l("copy.stay.status")}</h3><p>{l("copy.actual.stay.facts.independent.of.booking.status")}</p></div></div>
          <dl className="detail-list compact">
            <div><dt>{l("copy.planned.dates")}</dt><dd>{booking.checkInDate} → {booking.checkOutDate}</dd></div>
            <div><dt>{l("copy.actual.check.in")}</dt><dd>{dateTime(stay.actualCheckInTime, locale)}</dd></div>
            <div><dt>{l("copy.actual.checkout")}</dt><dd>{dateTime(stay.actualCheckOutTime, locale)}</dd></div>
            <div><dt>{l("copy.guest.count")}</dt><dd>{guests.length} / {l("copy.contract")} {booking.guestCount}</dd></div>
          </dl>
        </article>
      </div>

      <article className="panel">
        <div className="panel-heading"><div><h3>{l("copy.room.assignment.history")}</h3><p>{l("copy.current.and.previous.room.assignments")}</p></div></div>
        <div className="responsive-table">
          <table className="compact-table">
            <thead><tr><th>{l("copy.room")}</th><th>{l("copy.type")}</th><th>{l("copy.start")}</th><th>{l("copy.end")}</th><th>{l("copy.reason")}</th><th>{l("copy.room.status")}</th></tr></thead>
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
        <div className="panel-heading"><div><h3>{l("copy.stay.adjustments")}</h3><p>{l("stay.adjustmentContractGuidance")}</p></div></div>
        {adjustments.length === 0 ? <p className="empty-state">{l("copy.no.stay.adjustments.yet")}</p> : (
          <div className="responsive-table">
            <table className="compact-table">
              <thead><tr><th>{l("copy.type")}</th><th>{l("copy.effective.dates")}</th><th>{l("copy.reason")}</th><th>{l("copy.charge.basis")}</th><th>{l("copy.recorded.at")}</th></tr></thead>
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
                            {rate.dynamicPolicyVersion != null && <small>{l("copy.dynamic.pricing.v")}{rate.dynamicPolicyVersion}</small>}
                            {rate.manualOverrideId != null && (
                              <small>{l("copy.manual.override")}{rate.manualOverrideId} · {rate.manualOverrideType} {rate.manualOverrideValue} · {rate.manualOverrideReason} · {l("copy.operator")}{rate.manualOverrideOperatorId}</small>
                            )}
                            {rate.dynamicPolicyId == null && rate.manualOverrideId == null
                              && (rate.rateSource.startsWith('DYNAMIC') || rate.rateSource.startsWith('MANUAL'))
                              && <small>{l("copy.historical.record.detailed.price.source.was.not.saved")}</small>}
                          </div>
                        ))
                        : adjustment.lockedRate == null
                          ? l("copy.see.folio.details")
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
          <div><h3>{i18next.t('label.folio', { ns: 'common', lng: locale })} #{folio.id}</h3><p>{l("stay.folioBalanceGuidance")}</p></div>
          <strong>{folioStatus(folio.status, locale)}</strong>
        </div>
        <div className="folio-totals">
          <span>{l("copy.charges")} <strong>{money(folio.totalAmount, folio.currency, locale)}</strong></span>
          <span>{l("copy.paid")} <strong>{money(folio.paidAmount, folio.currency, locale)}</strong></span>
          <span>{l("copy.refunded")} <strong>{money(folio.refundedAmount, folio.currency, locale)}</strong></span>
          <span>{l("copy.transferred.to.ar")} <strong>{money(folio.arTransferredAmount, folio.currency, locale)}</strong></span>
          <span>{l("copy.balance")} <strong>{money(balance, folio.currency, locale)}</strong></span>
        </div>
        <div className="responsive-table">
          <table className="compact-table">
            <thead><tr><th>{l("copy.service.date")}</th><th>{l("copy.item")}</th><th>{l("copy.description")}</th><th>{l("copy.quantity")}</th><th>{l("copy.amount")}</th><th>{l("copy.source")}</th></tr></thead>
            <tbody>
              {folio.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.businessDate}</td><td>{folioItemLabel(item.itemType, locale)}</td><td>{folioItemDescriptionLabel(item.itemType, item.description, locale)}</td>
                  <td>{item.quantity}</td><td>{money(item.amount, folio.currency, locale)}</td><td>{item.sourceType || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {folio.payments.length > 0 && (
          <div className="payment-list">
            <h4>{l("copy.payments")}</h4>
            {folio.payments.map((payment) => (
              <div className="record-row" key={payment.id}>
                <span>{fundingSourceLabel(payment.paymentMethod, locale)}<small>{payment.referenceNo || paymentStatusLabel(String(payment.status), locale)}</small></span>
                <strong>{money(payment.amount, folio.currency, locale)}</strong>
                <small>{dateTime(payment.paidTime, locale)}</small>
              </div>
            ))}
          </div>
        )}
      </article>

      {stay.status === 1 && balance > 0 && (
        <article className="action-panel checkout-blocker">
          <div><p className="kicker">{i18next.t('decor.checkoutBlocked', { ns: 'common', lng: locale })}</p><h3>{l("copy.folio.is.not.settled")}</h3><p>{l("stay.checkoutPaymentGuidance")}</p></div>
          <label>
            {l("copy.payment.method")}
            <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
              <option value="CREDIT_CARD">{i18next.t('payment.creditCard', { ns: 'common', lng: locale })}</option>
              <option value="DEBIT_CARD">{i18next.t('payment.debitCard', { ns: 'common', lng: locale })}</option>
              <option value="ONLINE">{i18next.t('payment.online', { ns: 'common', lng: locale })}</option>
              <option value="OTHER">{i18next.t('payment.other', { ns: 'common', lng: locale })}</option>
              <option value="CASH">{i18next.t('payment.cash', { ns: 'common', lng: locale })}</option>
            </select>
          </label>
          <label>{l("copy.external.reference")}<input value={referenceNo} onChange={(event) => setReferenceNo(event.target.value)} maxLength={100} placeholder={l("copy.receipt.or.provider.reference")} /></label>
          <div className="actions"><button className="primary-button" disabled={busy} onClick={() => void settleBalance()}>{l("copy.record.received.payment")} {money(balance, folio.currency, locale)}</button></div>
        </article>
      )}

      {stay.status === 1 && balance < 0 && (
        <article className="action-panel checkout-blocker">
          <div>
            <p className="kicker">{i18next.t('decor.folioCredit', { ns: 'common', lng: locale })}</p>
            <h3>{l("copy.refund.due")} {money(-balance, folio.currency, locale)}</h3>
            <p>{l("copy.walletRefundCheckoutBlocker")}</p>
          </div>
          {booking.userId == null || booking.reservationSource === 'WALK_IN' ? (
            <p className="warning-banner">{l("copy.noCustomerWalletRefundPath")}</p>
          ) : (
            <>
              {pendingRefund ? (
                <div className="actions">
                  <span>{l("copy.refund")}{pendingRefund.id} · {paymentStatusLabel(String(pendingRefund.status), locale)} · {fundingSourceLabel(pendingRefund.destination, locale)} · {money(pendingRefund.amount, pendingRefund.currency, locale)}</span>
                  {canConfirmRefund && pendingRefund.requestedBy !== session?.user.id && (
                    <>
                      <label>{l("copy.review.reason")}<textarea value={refundReason} onChange={(event) => setRefundReason(event.target.value)} maxLength={255} /></label>
                      <ActionConfirm label={l("copy.confirm.wallet.refund")} message={l("copy.confirm.this.folio.refund.and.credit.the.customer.wallet")} disabled={busy || !refundReason.trim()} onConfirm={() => void confirmRefund()} />
                    </>
                  )}
                  {canConfirmRefund && pendingRefund.requestedBy === session?.user.id && (
                    <p className="workflow-note">{l("stay.refundSelfApprovalNote")}</p>
                  )}
                </div>
              ) : (
                <div className="actions">
                  <p className="workflow-note">{l("stay.customerRefundRequestGuidance")}</p>
                  <label>{l("copy.refund.request.reason")}<textarea value={refundRequestReason} onChange={(event) => setRefundRequestReason(event.target.value)} maxLength={255} /></label>
                  <ActionConfirm label={l("copy.initiate.wallet.refund")} message={l("copy.initiate.wallet.refund.confirm")} disabled={busy || !refundRequestReason.trim()} onConfirm={() => void requestRefund()} />
                </div>
              )}
            </>
          )}
        </article>
      )}

      {refunds.length > 0 && (
        <article className="panel">
          <h3>{l("copy.refund.history")}</h3>
          {refunds.map((refund) => (
            <div className="record-row" key={refund.id}>
              <span>#{refund.id} · {fundingSourceLabel(refund.destination, locale)}<small>{refund.reason}</small></span>
              <strong>{paymentStatusLabel(String(refund.status), locale)} · {money(refund.amount, refund.currency, locale)}</strong>
              <small>{dateTime(refund.processedTime ?? refund.createTime, locale)}</small>
            </div>
          ))}
        </article>
      )}

      {stay.status === 1 && balance === 0 && (
        <article className="action-panel">
          <div><p className="kicker">{i18next.t('decor.departure', { ns: 'common', lng: locale })}</p><h3>{l("copy.check.out")}</h3><p>{l("copy.checkoutRoomStatusEffect")}</p></div>
          {checkoutDateGuidance && <p className="warning-banner">{l("copy.review.the.checkout.date.first")}{checkoutDateGuidance}</p>}
          <div className="actions">
            <ActionConfirm
              label={l("copy.confirm.checkout")}
              message={i18next.t('stay.confirmCheckout', {
                ns: 'common', lng: locale, room: currentRoom?.roomNumber || '',
              })}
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
            <div><h3>{l("copy.checkout.and.housekeeping")}</h3><p>{l("stay.roomReleaseGuidance")}</p></div>
            {assignments[0] && <Link to={`/housekeeping?roomId=${assignments[0].roomId}`}>{l("copy.view.housekeeping.tasks")}</Link>}
          </div>
          {turnovers.length === 0 ? <p className="warning-banner">{l("copy.no.turnover.loaded.refresh.or.check.housekeeping.tasks")}</p> : turnovers.map((task) => (
            <div className="record-row" key={task.id}>
              <span>{l("copy.room")} {rooms[task.roomId]?.roomNumber || `#${task.roomId}`}<small>{i18next.t('label.turnover', { ns: 'common', lng: locale })} #{task.id} · {i18next.t('label.task', { ns: 'common', lng: locale })} #{task.taskId}</small></span>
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
  return folioStatusLabel(status, locale)
}

function roomStatus(status: number, locale: 'zh-CN' | 'en') {
  return roomStatusLabel(status, locale)
}

function turnoverStatus(status: number, locale: 'zh-CN' | 'en') {
  const keys: Record<number, string> = {
    0: 'stay.turnoverUnclaimed',
    1: 'stay.turnoverInProgress',
    2: 'stay.turnoverCompleted',
  }
  return i18next.t(keys[status] || 'enum.unknown', { ns: 'common', lng: locale, value: status })
}

function adjustmentType(type: number, locale: 'zh-CN' | 'en') {
  const keys: Record<number, string> = {
    1: 'stay.adjustmentExtension',
    2: 'stay.adjustmentEarlyCheckout',
    3: 'stay.adjustmentLateCheckout',
  }
  return i18next.t(keys[type] || 'stay.unknownAdjustment', { ns: 'common', lng: locale, value: type })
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
  const l = (value: string) => i18next.t(value, { ns: 'features.stay.stay_detail_copy', lng: locale })
  return (
    <label>
      {l("copy.reason.notes")}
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
  const l = (value: string) => i18next.t(value, { ns: 'features.stay.stay_detail_copy', lng: locale })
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
          <button type="button" onClick={() => setOpen(false)}>{l("copy.cancel")}</button>
          <button
            type="button"
            className={tone === 'danger' ? 'danger-button' : 'primary-button'}
            disabled={disabled}
            onClick={confirm}
          >
            {l("copy.confirm")}
          </button>
        </div>
      )}
    </div>
  )
}

function message(cause: unknown, l: (text: string) => string) {
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `${l("copy.the.record.was.changed.by.another.employee")}${cause.message}`
    if (cause.status === 403) return l("copy.you.are.not.authorized.to.perform.this.action")
    if (cause.status === 404) return l("copy.the.stay.or.related.record.was.not.found")
  }
  if (cause instanceof Error && cause.message.includes('Explicit Early Checkout')) {
    return l("stay.checkoutDateMismatchGuidance")
  }
  if (cause instanceof Error && cause.message.includes('Extension conflicts')) {
    return l("stay.extensionConflictGuidance")
  }
  return cause instanceof Error ? cause.message : l("copy.request.failed")
}
