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
import { useLocale } from '../i18n/useLocale'
import { useReservationDetailText, type ReservationDetailMessageKey } from '../features/reservation/detail-messages'
import type { Locale } from '../i18n/locale'

export function ReservationDetailPage() {
  const { locale } = useLocale()
  const t = useReservationDetailText()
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
  const [notice, setNotice] = useState<ReservationDetailMessageKey | null>(null)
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
      setError(message(cause, t))
    } finally {
      setLoading(false)
    }
  }, [id, t])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function run(action: () => Promise<Reservation>, success: ReservationDetailMessageKey) {
    setBusy(true)
    setError('')
    setNotice(null)
    try {
      await action()
      setNotice(success)
      await load()
    } catch (cause) {
      setError(message(cause, t))
    } finally {
      setBusy(false)
    }
  }

  async function registerGuest(request: AddBookingGuestRequest): Promise<boolean> {
    setBusy(true)
    setError('')
      setNotice(null)
    try {
      await addBookingGuest(id, request)
      setGuests(await getBookingGuests(id))
      setNotice('guestRegistered')
      return true
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 409
        ? `${t('guestChanged')}: ${cause.message}`
        : message(cause, t))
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

  function confirmReservationAction(action: () => Promise<Reservation>, success: ReservationDetailMessageKey) {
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
    setNotice(null)
    try {
      await confirmGuestRegistration(id)
      const stay = await checkInReservation(id)
      navigate(`/stays/${stay.id}`, { replace: true })
    } catch (cause) {
      setError(message(cause, t))
      await load()
    } finally {
      setBusy(false)
    }
  }

  if (!Number.isInteger(id) || id <= 0) return <p className="error-banner">{t('invalidId')}</p>
  if (loading && !booking) return <p className="state-card">{t('loading')}</p>
  if (!booking) return <p className="error-banner">{error || t('missing')}</p>

  const selectedRoom = Number(roomId)
  const assignedOptionMissing = booking.reservedRoomId != null && !rooms.some((room) => room.id === booking.reservedRoomId)
  const primaryGuest = guests.find((entry) => entry.role === 'PRIMARY')?.guest
  const approvalBlocker = roomReadError
    ? t('roomReadFailed')
    : stayReadError
      ? t('stayReadFailed')
    : !selectedRoom
      ? rooms.length === 0 ? t('noRooms') : t('chooseSpecificRoom')
      : null
  const checkInBlocker = checkInBlockReason(
    booking,
    guests,
    assignedRoom,
    hotelDate,
    guestReadError,
    stayReadError,
    locale,
    t,
  )
  const checkInReady = checkInBlocker == null

  return (
    <section>
      <Link className="back-link" to="/reservations">← {t('back')}</Link>
      <div className="page-heading">
        <div>
          <p className="kicker">RESERVATION #{booking.id}</p>
          <h2>{booking.bookerName || t('bookerUnknown')}</h2>
          <p>{booking.roomTypeName} · {booking.checkInDate} {t('to')} {booking.checkOutDate}</p>
        </div>
        <span className={`status-badge status-${booking.status}`}>{reservationStatus(booking.status, locale)}</span>
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{t(notice)}</p>}

      <div className="summary-grid">
        <article className="summary-card"><span>{t('contractAmount')}</span><strong>{money(booking.totalPrice, 'CNY', locale)}</strong><small>{t('acceptedQuote')}</small></article>
        <article className="summary-card"><span>{t('depositReceived')}</span><strong>{money(deposit?.received || 0, 'CNY', locale)}</strong><small>{booking.reservationSource === 'WALK_IN' ? t('walkInNoDeposit') : `${t('available')} ${money(deposit?.available || 0, 'CNY', locale)}`}</small></article>
        <article className="summary-card"><span>{t('room')}</span><strong>{booking.reservedRoomNumber || t('unassigned')}</strong><small>{assignedRoom ? roomStatus(assignedRoom.status, locale) : `Room ID ${booking.reservedRoomId || '—'}`}</small></article>
        <article className="summary-card"><span>{t('source')}</span><strong>{booking.reservationSource}</strong><small>{dateTime(booking.createTime, locale)}</small></article>
      </div>

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>{t('contractBooker')}</h3><p>{t('contractIntro')}</p></div></div>
          <dl className="detail-list">
            <div><dt>Booking ID</dt><dd>#{booking.id}</dd></div>
            <div><dt>{t('booker')}</dt><dd>{booking.bookerName || '—'}</dd></div>
            <div><dt>{t('contact')}</dt><dd>{booking.bookerEmail || booking.bookerPhone || '—'}</dd></div>
            <div><dt>{t('roomType')}</dt><dd>{booking.roomTypeName} (#{booking.roomTypeId})</dd></div>
            <div><dt>{t('dates')}</dt><dd>{booking.checkInDate} → {booking.checkOutDate}</dd></div>
            <div><dt>{t('guests')}</dt><dd>{booking.guestCount}</dd></div>
            <div><dt>{t('updated')}</dt><dd>{dateTime(booking.updateTime, locale)}</dd></div>
          </dl>
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>{t('guestProfiles')}</h3><p>{t('guestProfilesIntro')}</p></div></div>
          {guests.length === 0 ? <p className="empty-state">{t('noGuests')}</p> : guests.map((entry) => (
            <div className="guest-row" key={entry.relationId}>
              <div><strong>{entry.guest.firstName} {entry.guest.lastName}</strong><small>{entry.role} · {entry.guest.nationality || t('nationalityMissing')}</small></div>
              <span>{entry.guest.documentType || t('documentMissing')}</span>
            </div>
          ))}
        </article>
      </div>

      {stayReadError && <p className="warning-banner">{t('stayReadWarning')}</p>}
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
        <div className="panel-heading"><div><h3>{t('snapshot')}</h3><p>{t('snapshotIntro')}</p></div><strong>{price?.version ? `${price.version.currency} ${price.version.totalPrice}` : t('noSnapshot')}</strong></div>
        <div className="nightly-grid">
          {price?.nightlyRates.map((night) => <div key={night.id}><span>{night.stayDate}</span><strong>{money(night.rateAmount, price.version?.currency || 'CNY', locale)}</strong><small>{night.rateSource}</small></div>)}
        </div>
      </article>

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>{t('depositPayments')}</h3><p>Reservation Deposit Ledger</p></div></div>
          {booking.reservationSource === 'WALK_IN' ? (
            <p className="empty-state">{t('walkInFolio')}</p>
          ) : (
            <>
              <dl className="detail-list compact">
                <div><dt>{t('received')}</dt><dd>{money(deposit?.received || 0, 'CNY', locale)}</dd></div>
                <div><dt>{t('refunded')}</dt><dd>{money((deposit?.refunded || 0) + (deposit?.externalRefunded || 0), 'CNY', locale)}</dd></div>
                <div><dt>{t('pendingRefund')}</dt><dd>{money(deposit?.pendingRefund || 0, 'CNY', locale)}</dd></div>
                <div><dt>{t('transferred')}</dt><dd>{money(deposit?.transferred || 0, 'CNY', locale)}</dd></div>
              </dl>
              {payments.map((payment) => <div className="record-row" key={payment.id}><span>{payment.paymentMethod}</span><strong>{money(payment.amount, 'CNY', locale)}</strong><small>{dateTime(payment.receivedTime, locale)}</small></div>)}
              {refunds.map((refund) => <div className="record-row" key={refund.id}><span>{t('refundStatus')} {refund.status}</span><strong>{money(refund.amount, refund.currency, locale)}</strong><small>{refund.reason}</small></div>)}
            </>
          )}
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>{t('cancellationPolicy')}</h3><p>{t('policyIntro')}</p></div></div>
          {booking.cancellationPolicy ? (
            <>
              <p><strong>{booking.cancellationPolicy.policy.name}</strong> · v{booking.cancellationPolicy.policy.versionNo}</p>
              {booking.cancellationPolicy.bands.map((band) => <div className="policy-row" key={band.id}><span>{t('leadDays')} {band.minLeadDays}{band.maxLeadDays == null ? '+' : `–${band.maxLeadDays}`} {t('days')}</span><strong>{t('refundPercent')} {band.refundPercent}%</strong></div>)}
            </>
          ) : <p className="empty-state">{t('noPolicy')}</p>}
        </article>
      </div>

      {(booking.status === 0 || booking.status === 1) && !existingStayId && (
        <article className="action-panel">
          <div>
            <p className="kicker">ROOM CONTROL</p>
            <h3>{booking.status === 0 ? t('approveAssign') : t('reassign')}</h3>
            <p>{t('roomHint')}</p>
          </div>
          <label>
            {t('eligibleRoom')}
            <select value={roomId} onChange={(event) => setRoomId(event.target.value)}>
              <option value="">{t('chooseRoom')}</option>
              {assignedOptionMissing && <option value={booking.reservedRoomId!}>{t('currentRoom')} {booking.reservedRoomNumber}</option>}
              {rooms.map((room) => <option value={room.id} key={room.id}>#{room.id} · {t('roomNumber')} {room.roomNumber} · {room.floor} {t('floor')}</option>)}
            </select>
          </label>
          {booking.status === 1 && <label>{t('reassignmentReason')}<input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} /></label>}
          <div className="actions">
            {booking.status === 0 ? (
              <>
                <button className="primary-button" disabled={busy || approvalBlocker != null} onClick={() => void run(() => approveReservation(id, selectedRoom), 'approved')}>{t('approve')}</button>
                <button className="danger-button" disabled={busy} onClick={() => setConfirmAction('reject')}>{t('reject')}</button>
              </>
            ) : (
              <>
                <button className="primary-button" disabled={busy || !selectedRoom || selectedRoom === booking.reservedRoomId} onClick={() => setConfirmAction('assign')}>{t('updateRoom')}</button>
                {booking.reservationSource === 'STAFF_DIRECT' && !existingStayId && (
                  <button className="danger-button" disabled={busy} onClick={() => setConfirmAction('cancel')}>
                    {t('hotelCancel')}
                  </button>
                )}
              </>
            )}
          </div>
          {confirmAction === 'cancel' && (
            <div className="inline-confirm" role="group" aria-label={t('cancelConfirm')}>
              <p>
                {t('cancelExplanation')}
              </p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t('backAction')}</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(
                  () => cancelStaffDirectReservation(id),
                  'cancelled',
                )}
              >
                {t('confirmHotelCancel')}
              </button>
            </div>
          )}
          {confirmAction === 'reject' && (
            <div className="inline-confirm" role="group" aria-label={t('rejectConfirm')}>
              <p>{t('rejectExplanation')}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t('cancel')}</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(() => declineReservation(id), 'rejected')}
              >
                {t('confirm')}
              </button>
            </div>
          )}
          {confirmAction === 'assign' && (
            <div className="inline-confirm" role="group" aria-label={t('updateConfirm')}>
              <p>{t('updateExplanation')}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t('cancel')}</button>
              <button
                type="button"
                className="primary-button"
                disabled={busy || !selectedRoom}
                onClick={() => confirmReservationAction(() => assignRoom(id, selectedRoom, reason), 'roomUpdated')}
              >
                {t('confirm')}
              </button>
            </div>
          )}
          {booking.status === 0 && approvalBlocker && <p className="warning-banner">{t('cannotApprove')}: {approvalBlocker}</p>}
          {booking.status === 1 && booking.reservationSource !== 'STAFF_DIRECT' && !existingStayId &&
            <p className="workflow-note">{t('staffOnlyCancel')}</p>}
        </article>
      )}

      {booking.status === 5 && deposit && deposit.available > 0 && (
        <article className="action-panel">
          <div>
            <p className="kicker">DEPOSIT RECONCILIATION</p>
            <h3>{t('reconcile')}</h3>
            <p>{t('reconcileIntro')}</p>
          </div>
          <button
            type="button"
            className="danger-button"
            disabled={busy}
            onClick={() => setConfirmAction('reject')}
          >
            {t('reconcileAction')}
          </button>
          {confirmAction === 'reject' && (
            <div className="inline-confirm" role="group" aria-label={t('reconcileConfirm')}>
              <p>{t('reconcileExplanation')}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t('cancel')}</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(
                  () => declineReservation(id),
                  'reconciled',
                )}
              >
                {t('confirm')}
              </button>
            </div>
          )}
        </article>
      )}

      {booking.status === 1 && !existingStayId && !stayReadError && (
        <article className="action-panel checkin-panel">
          <div>
            <p className="kicker">ARRIVAL</p>
            <h3>{t('checkIn')}</h3>
            <p>{t('checkInIntro')}</p>
          </div>
          <dl className="detail-list compact">
            <div><dt>{t('plannedArrival')}</dt><dd>{booking.checkInDate}</dd></div>
            <div><dt>{t('plannedDeparture')}</dt><dd>{booking.checkOutDate}</dd></div>
            <div><dt>{t('room')}</dt><dd>{booking.reservedRoomNumber} · {assignedRoom ? roomStatus(assignedRoom.status, locale) : t('roomLoading')}</dd></div>
            <div><dt>{t('guests')}</dt><dd>{guests.length} {t('contract')} {booking.guestCount}</dd></div>
            <div><dt>{t('usableDeposit')}</dt><dd>{money(deposit?.available || 0, 'CNY', locale)}</dd></div>
          </dl>
          <div className="actions">
            <button className="primary-button" disabled={busy || !checkInReady} onClick={() => setConfirmAction('checkin')}>{t('confirmGuestCheckIn')}</button>
          </div>
          {checkInBlocker && <p className="warning-banner">{t('cannotCheckIn')}: {checkInBlocker}</p>}
          {confirmAction === 'checkin' && (
            <div className="inline-confirm" role="group" aria-label={t('checkInConfirm')}>
              <p>{t('checkInExplanation')}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t('cancel')}</button>
              <button
                type="button"
                className="primary-button"
                disabled={busy || !checkInReady}
                onClick={confirmCheckIn}
              >
                {t('confirm')}
              </button>
            </div>
          )}
          {assignedRoom && ![1, 2].includes(assignedRoom.status) && <p className="warning-banner">{t('roomCannotCheckIn')}: {roomStatus(assignedRoom.status, locale)}</p>}
        </article>
      )}

      {existingStayId && (
        <article className="success-banner linked-stay">
          {t('linkedStay')} <Link to={`/stays/${existingStayId}`}>{t('openStay')} #{existingStayId}</Link>
        </article>
      )}
    </section>
  )
}

function roomStatus(status: number, locale: Locale) {
  const states = locale === 'en'
    ? { 0: 'Disabled', 1: 'Available', 2: 'Booked', 3: 'Maintenance', 4: 'Occupied' }
    : { 0: '已停用', 1: '可售', 2: '已预订', 3: '维修中', 4: '入住中' }
  return (states as Record<number, string>)[status] || `${locale === 'en' ? 'Status' : '状态'} ${status}`
}

function checkInBlockReason(
  booking: Reservation,
  guests: BookingGuest[],
  assignedRoom: AssignedRoom | null,
  hotelDate: string | null,
  guestReadError: boolean,
  stayReadError: boolean,
  locale: Locale,
  t: ReturnType<typeof useReservationDetailText>,
): string | null {
  if (stayReadError) return t('stayReadFailed')
  if (guestReadError) return t('guestReadFailed')
  const primary = guests.find((entry) => entry.role === 'PRIMARY')?.guest
  if (!primary) return t('noPrimary')
  if (!primary.firstName || !primary.lastName || !primary.nationality
    || !primary.documentType || !primary.documentNumber) {
    return t('primaryIncomplete')
  }
  if (guests.length > booking.guestCount) return t('tooManyGuests')
  if (!booking.reservedRoomId) return t('noAssignedRoom')
  if (!assignedRoom) return t('assignedRoomFailed')
  if (![1, 2].includes(assignedRoom.status)) {
    return locale === 'en'
      ? `Room status is ${roomStatus(assignedRoom.status, locale)}. Resolve the room status first.`
      : `当前房态为 ${roomStatus(assignedRoom.status, locale)}，请先处理房态。`
  }
  if (!hotelDate) return t('hotelDateFailed')
  if (hotelDate !== booking.checkInDate) {
    return locale === 'en'
      ? `Planned arrival is ${booking.checkInDate}; hotel date is ${hotelDate}. Review the check-in date rule.`
      : `计划入住日为 ${booking.checkInDate}，酒店今日为 ${hotelDate}；请核对日期规则。`
  }
  return null
}

function message(cause: unknown, t: ReturnType<typeof useReservationDetailText>) {
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `${t('changed')}: ${cause.message}`
    if (cause.status === 403) return t('noPermission')
    if (cause.status === 404) return t('resourceMissing')
  }
  return cause instanceof Error ? cause.message : t('requestFailed')
}
