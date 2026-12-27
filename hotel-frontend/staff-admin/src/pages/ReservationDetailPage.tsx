import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { roomStatusLabel } from '../features/front-desk/room-status'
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
import { financialStatusLabel, fundingSourceLabel, guestRoleLabel, reservationSourceLabel } from '../i18n/business-labels'
type ReservationDetailMessageKey = string
import type { Locale } from '../i18n/locale'

export function ReservationDetailPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.reservation.detail_messages').t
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
  const [businessDate, setBusinessDate] = useState<string | null>(null)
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
        apiFetch<{ hotelDate: string; businessDate: string }>('/api/admin/time-context'),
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
      setBusinessDate(timeResult.status === 'fulfilled' ? (timeResult.value.businessDate || timeResult.value.hotelDate) : null)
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
        ? `${t("pair.guestChanged")}: ${cause.message}`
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

  if (!Number.isInteger(id) || id <= 0) return <p className="error-banner">{t("pair.invalidId")}</p>
  if (loading && !booking) return <p className="state-card">{t("pair.loading")}</p>
  if (!booking) return <p className="error-banner">{error || t("pair.missing")}</p>

  const selectedRoom = Number(roomId)
  const assignedOptionMissing = booking.reservedRoomId != null && !rooms.some((room) => room.id === booking.reservedRoomId)
  const primaryGuest = guests.find((entry) => entry.role === 'PRIMARY')?.guest
  const approvalBlocker = roomReadError
    ? t("pair.roomReadFailed")
    : stayReadError
      ? t("pair.stayReadFailed")
    : !selectedRoom
      ? rooms.length === 0 ? t("pair.noRooms") : t("pair.chooseSpecificRoom")
      : null
  const checkInBlocker = checkInBlockReason(
    booking,
    guests,
    assignedRoom,
    businessDate,
    guestReadError,
    stayReadError,
    locale,
    t,
  )
  const checkInReady = checkInBlocker == null

  return (
    <section>
      <Link className="back-link" to="/reservations">← {t("pair.back")}</Link>
      <div className="page-heading">
        <div>
          <p className="kicker">{i18next.t('label.reservation', { ns: 'common', lng: locale })} #{booking.id}</p>
          <h2>{booking.bookerName || t("pair.bookerUnknown")}</h2>
          <p>{booking.roomTypeName} · {booking.checkInDate} {t("pair.to")} {booking.checkOutDate}</p>
        </div>
        <span className={`status-badge status-${booking.status}`}>{reservationStatus(booking.status, locale)}</span>
      </div>

      {error && <p className="error-banner">{error}</p>}
      {notice && <p className="success-banner">{t(`pair.${notice}`)}</p>}

      <div className="summary-grid">
        <article className="summary-card"><span>{t("pair.contractAmount")}</span><strong>{money(booking.totalPrice, 'CNY', locale)}</strong><small>{t("pair.acceptedQuote")}</small></article>
        <article className="summary-card"><span>{t("pair.depositReceived")}</span><strong>{money(deposit?.received || 0, 'CNY', locale)}</strong><small>{booking.reservationSource === 'WALK_IN' ? t("pair.walkInNoDeposit") : `${t("pair.available")} ${money(deposit?.available || 0, 'CNY', locale)}`}</small></article>
        <article className="summary-card"><span>{t("pair.room")}</span><strong>{booking.reservedRoomNumber || t("pair.unassigned")}</strong><small>{assignedRoom ? roomStatus(assignedRoom.status, locale) : `Room ID ${booking.reservedRoomId || '—'}`}</small></article>
        <article className="summary-card"><span>{t("pair.source")}</span><strong>{reservationSourceLabel(booking.reservationSource, locale)}</strong><small>{dateTime(booking.createTime, locale)}</small></article>
      </div>

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>{t("pair.contractBooker")}</h3><p>{t("pair.contractIntro")}</p></div></div>
          <dl className="detail-list">
            <div><dt>{i18next.t('label.booking', { ns: 'common', lng: locale })} ID</dt><dd>#{booking.id}</dd></div>
            <div><dt>{t("pair.booker")}</dt><dd>{booking.bookerName || '—'}</dd></div>
            <div><dt>{t("pair.contact")}</dt><dd>{booking.bookerEmail || booking.bookerPhone || '—'}</dd></div>
            <div><dt>{t("pair.roomType")}</dt><dd>{booking.roomTypeName} (#{booking.roomTypeId})</dd></div>
            <div><dt>{t("pair.dates")}</dt><dd>{booking.checkInDate} → {booking.checkOutDate}</dd></div>
            <div><dt>{t("pair.guests")}</dt><dd>{booking.guestCount}</dd></div>
            <div><dt>{t("pair.updated")}</dt><dd>{dateTime(booking.updateTime, locale)}</dd></div>
          </dl>
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>{t("pair.guestProfiles")}</h3><p>{t("pair.guestProfilesIntro")}</p></div></div>
          {guests.length === 0 ? <p className="empty-state">{t("pair.noGuests")}</p> : guests.map((entry) => (
            <div className="guest-row" key={entry.relationId}>
              <div><strong>{entry.guest.firstName} {entry.guest.lastName}</strong><small>{guestRoleLabel(entry.role, locale)} · {entry.guest.nationality || t("pair.nationalityMissing")}</small></div>
              <span>{entry.guest.documentType || t("pair.documentMissing")}</span>
            </div>
          ))}
        </article>
      </div>

      {stayReadError && <p className="warning-banner">{t("pair.stayReadWarning")}</p>}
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
        <div className="panel-heading"><div><h3>{t("pair.snapshot")}</h3><p>{t("pair.snapshotIntro")}</p></div><strong>{price?.version ? `${price.version.currency} ${price.version.totalPrice}` : t("pair.noSnapshot")}</strong></div>
        <div className="nightly-grid">
          {price?.nightlyRates.map((night) => <div key={night.id}><span>{night.stayDate}</span><strong>{money(night.rateAmount, price.version?.currency || 'CNY', locale)}</strong><small>{night.rateSource}</small></div>)}
        </div>
      </article>

      <div className="detail-columns">
        <article className="panel">
          <div className="panel-heading"><div><h3>{t("pair.depositPayments")}</h3><p>{i18next.t('label.reservationDepositLedger', { ns: 'common', lng: locale })}</p></div></div>
          {booking.reservationSource === 'WALK_IN' ? (
            <p className="empty-state">{t("pair.walkInFolio")}</p>
          ) : (
            <>
              <dl className="detail-list compact">
                <div><dt>{t("pair.received")}</dt><dd>{money(deposit?.received || 0, 'CNY', locale)}</dd></div>
                <div><dt>{t("pair.refunded")}</dt><dd>{money((deposit?.refunded || 0) + (deposit?.externalRefunded || 0), 'CNY', locale)}</dd></div>
                <div><dt>{t("pair.pendingRefund")}</dt><dd>{money(deposit?.pendingRefund || 0, 'CNY', locale)}</dd></div>
                <div><dt>{t("pair.transferred")}</dt><dd>{money(deposit?.transferred || 0, 'CNY', locale)}</dd></div>
              </dl>
              {payments.map((payment) => <div className="record-row" key={payment.id}><span>{fundingSourceLabel(payment.paymentMethod, locale)}</span><strong>{money(payment.amount, 'CNY', locale)}</strong><small>{dateTime(payment.receivedTime, locale)}</small></div>)}
              {refunds.map((refund) => <div className="record-row" key={refund.id}><span>{t("pair.refundStatus")} {financialStatusLabel(refund.status, locale)}</span><strong>{money(refund.amount, refund.currency, locale)}</strong><small>{refund.reason}</small></div>)}
            </>
          )}
        </article>

        <article className="panel">
          <div className="panel-heading"><div><h3>{t("pair.cancellationPolicy")}</h3><p>{t("pair.policyIntro")}</p></div></div>
          {booking.cancellationPolicy ? (
            <>
              <p><strong>{booking.cancellationPolicy.policy.name}</strong> · v{booking.cancellationPolicy.policy.versionNo}</p>
              {booking.cancellationPolicy.bands.map((band) => <div className="policy-row" key={band.id}><span>{t("pair.leadDays")} {band.minLeadDays}{band.maxLeadDays == null ? '+' : `–${band.maxLeadDays}`} {t("pair.days")}</span><strong>{t("pair.refundPercent")} {band.refundPercent}%</strong></div>)}
            </>
          ) : <p className="empty-state">{t("pair.noPolicy")}</p>}
        </article>
      </div>

      {(booking.status === 0 || booking.status === 1) && !existingStayId && (
        <article className="action-panel">
          <div>
            <p className="kicker">{i18next.t('decor.roomControl', { ns: 'common', lng: locale })}</p>
            <h3>{booking.status === 0 ? t("pair.approveAssign") : t("pair.reassign")}</h3>
            <p>{t("pair.roomHint")}</p>
          </div>
          <label>
            {t("pair.eligibleRoom")}
            <select value={roomId} onChange={(event) => setRoomId(event.target.value)}>
              <option value="">{t("pair.chooseRoom")}</option>
              {assignedOptionMissing && <option value={booking.reservedRoomId!}>{t("pair.currentRoom")} {booking.reservedRoomNumber}</option>}
              {rooms.map((room) => <option value={room.id} key={room.id}>#{room.id} · {t("pair.roomNumber")} {room.roomNumber} · {room.floor} {t("pair.floor")}</option>)}
            </select>
          </label>
          {booking.status === 1 && <label>{t("pair.reassignmentReason")}<input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} /></label>}
          <div className="actions">
            {booking.status === 0 ? (
              <>
                <button className="primary-button" disabled={busy || approvalBlocker != null} onClick={() => void run(() => approveReservation(id, selectedRoom), 'approved')}>{t("pair.approve")}</button>
                <button className="danger-button" disabled={busy} onClick={() => setConfirmAction('reject')}>{t("pair.reject")}</button>
              </>
            ) : (
              <>
                <button className="primary-button" disabled={busy || !selectedRoom || selectedRoom === booking.reservedRoomId} onClick={() => setConfirmAction('assign')}>{t("pair.updateRoom")}</button>
                {booking.reservationSource === 'STAFF_DIRECT' && !existingStayId && (
                  <button className="danger-button" disabled={busy} onClick={() => setConfirmAction('cancel')}>
                    {t("pair.hotelCancel")}
                  </button>
                )}
              </>
            )}
          </div>
          {confirmAction === 'cancel' && (
            <div className="inline-confirm" role="group" aria-label={t("pair.cancelConfirm")}>
              <p>
                {t("pair.cancelExplanation")}
              </p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t("pair.backAction")}</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(
                  () => cancelStaffDirectReservation(id),
                  'cancelled',
                )}
              >
                {t("pair.confirmHotelCancel")}
              </button>
            </div>
          )}
          {confirmAction === 'reject' && (
            <div className="inline-confirm" role="group" aria-label={t("pair.rejectConfirm")}>
              <p>{t("pair.rejectExplanation")}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t("pair.cancel")}</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(() => declineReservation(id), 'rejected')}
              >
                {t("pair.confirm")}
              </button>
            </div>
          )}
          {confirmAction === 'assign' && (
            <div className="inline-confirm" role="group" aria-label={t("pair.updateConfirm")}>
              <p>{t("pair.updateExplanation")}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t("pair.cancel")}</button>
              <button
                type="button"
                className="primary-button"
                disabled={busy || !selectedRoom}
                onClick={() => confirmReservationAction(() => assignRoom(id, selectedRoom, reason), 'roomUpdated')}
              >
                {t("pair.confirm")}
              </button>
            </div>
          )}
          {booking.status === 0 && approvalBlocker && <p className="warning-banner">{t("pair.cannotApprove")}: {approvalBlocker}</p>}
          {booking.status === 1 && booking.reservationSource !== 'STAFF_DIRECT' && !existingStayId &&
            <p className="workflow-note">{t("pair.staffOnlyCancel")}</p>}
        </article>
      )}

      {booking.status === 5 && deposit && deposit.available > 0 && (
        <article className="action-panel">
          <div>
            <p className="kicker">{i18next.t('decor.depositReconciliation', { ns: 'common', lng: locale })}</p>
            <h3>{t("pair.reconcile")}</h3>
            <p>{t("pair.reconcileIntro")}</p>
          </div>
          <button
            type="button"
            className="danger-button"
            disabled={busy}
            onClick={() => setConfirmAction('reject')}
          >
            {t("pair.reconcileAction")}
          </button>
          {confirmAction === 'reject' && (
            <div className="inline-confirm" role="group" aria-label={t("pair.reconcileConfirm")}>
              <p>{t("pair.reconcileExplanation")}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t("pair.cancel")}</button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => confirmReservationAction(
                  () => declineReservation(id),
                  'reconciled',
                )}
              >
                {t("pair.confirm")}
              </button>
            </div>
          )}
        </article>
      )}

      {booking.status === 1 && !existingStayId && !stayReadError && (
        <article className="action-panel checkin-panel">
          <div>
            <p className="kicker">{i18next.t('decor.arrival', { ns: 'common', lng: locale })}</p>
            <h3>{t("pair.checkIn")}</h3>
            <p>{t("pair.checkInIntro")}</p>
          </div>
          <dl className="detail-list compact">
            <div><dt>{t("pair.plannedArrival")}</dt><dd>{booking.checkInDate}</dd></div>
            <div><dt>{t("pair.plannedDeparture")}</dt><dd>{booking.checkOutDate}</dd></div>
            <div><dt>{t("pair.room")}</dt><dd>{booking.reservedRoomNumber} · {assignedRoom ? roomStatus(assignedRoom.status, locale) : t("pair.roomLoading")}</dd></div>
            <div><dt>{t("pair.guests")}</dt><dd>{guests.length} {t("pair.contract")} {booking.guestCount}</dd></div>
            <div><dt>{t("pair.usableDeposit")}</dt><dd>{money(deposit?.available || 0, 'CNY', locale)}</dd></div>
          </dl>
          <div className="actions">
            <button className="primary-button" disabled={busy || !checkInReady} onClick={() => setConfirmAction('checkin')}>{t("pair.confirmGuestCheckIn")}</button>
          </div>
          {checkInBlocker && <p className="warning-banner">{t("pair.cannotCheckIn")}: {checkInBlocker}</p>}
          {confirmAction === 'checkin' && (
            <div className="inline-confirm" role="group" aria-label={t("pair.checkInConfirm")}>
              <p>{t("pair.checkInExplanation")}</p>
              <button type="button" onClick={() => setConfirmAction(null)}>{t("pair.cancel")}</button>
              <button
                type="button"
                className="primary-button"
                disabled={busy || !checkInReady}
                onClick={confirmCheckIn}
              >
                {t("pair.confirm")}
              </button>
            </div>
          )}
          {assignedRoom && ![1, 2].includes(assignedRoom.status) && <p className="warning-banner">{t("pair.roomCannotCheckIn")}: {roomStatus(assignedRoom.status, locale)}</p>}
        </article>
      )}

      {existingStayId && (
        <article className="success-banner linked-stay">
          {t("pair.linkedStay")} <Link to={`/stays/${existingStayId}`}>{t("pair.openStay")} #{existingStayId}</Link>
        </article>
      )}
    </section>
  )
}

function roomStatus(status: number, locale: Locale) {
  return roomStatusLabel(status, locale)
}

function checkInBlockReason(
  booking: Reservation,
  guests: BookingGuest[],
  assignedRoom: AssignedRoom | null,
  businessDate: string | null,
  guestReadError: boolean,
  stayReadError: boolean,
  locale: Locale,
  t: (key: string) => string,
): string | null {
  if (stayReadError) return t("pair.stayReadFailed")
  if (guestReadError) return t("pair.guestReadFailed")
  const primary = guests.find((entry) => entry.role === 'PRIMARY')?.guest
  if (!primary) return t("pair.noPrimary")
  if (!primary.firstName || !primary.lastName || !primary.nationality
    || !primary.documentType || !primary.documentNumber) {
    return t("pair.primaryIncomplete")
  }
  if (guests.length > booking.guestCount) return t("pair.tooManyGuests")
  if (!booking.reservedRoomId) return t("pair.noAssignedRoom")
  if (!assignedRoom) return t("pair.assignedRoomFailed")
  if (![1, 2].includes(assignedRoom.status)) {
    return i18next.t('booking.roomStatusBlocker', {
      ns: 'common', lng: locale, status: roomStatus(assignedRoom.status, locale),
    })
  }
  if (!businessDate) return t("pair.hotelDateFailed")
  if (businessDate !== booking.checkInDate) {
    return i18next.t('booking.arrivalDateBlocker', {
      ns: 'common', lng: locale, arrival: booking.checkInDate, hotelDate: businessDate,
    })
  }
  return null
}

function message(cause: unknown, t: (key: string) => string) {
  if (cause instanceof ApiError) {
    if (cause.status === 409) return `${t("pair.changed")}: ${cause.message}`
    if (cause.status === 403) return t("pair.noPermission")
    if (cause.status === 404) return t("pair.resourceMissing")
  }
  return cause instanceof Error ? cause.message : t("pair.requestFailed")
}
