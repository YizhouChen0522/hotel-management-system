import { displayError } from '../i18n/error-display'
import { reservationSourceLabel } from '../i18n/business-labels'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import { listReservations } from '../features/reservation/reservation-api'
import { money, reservationStatus } from '../features/reservation/format'
import type { PageResult, Reservation } from '../types/reservation'
import { useLocale } from '../i18n/useLocale'


const empty: PageResult<Reservation> = {
  items: [],
  page: 1,
  pageSize: 20,
  total: 0,
  hasNext: false,
  searchMode: false,
}

export function ReservationsPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.reservation.reservation_messages').t
  const [result, setResult] = useState(empty)
  const [status, setStatus] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [filters, setFilters] = useState({ status: '', startDate: '', endDate: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (page: number) => {
    setLoading(true)
    setError('')
    try {
      setResult(await listReservations({
        page,
        pageSize: 20,
        status: filters.status === '' ? undefined : Number(filters.status),
        startDate: filters.status === '' ? filters.startDate || undefined : undefined,
        endDate: filters.status === '' ? filters.endDate || undefined : undefined,
      }))
    } catch (cause) {
      setError(displayError(cause, t("pair.loadFailed"), locale))
    } finally {
      setLoading(false)
    }
  }, [filters, locale, t])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(1), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  function search(event: FormEvent) {
    event.preventDefault()
    if ((startDate && !endDate) || (!startDate && endDate)) {
      setError(t("pair.datePair"))
      return
    }
    setFilters({ status, startDate, endDate })
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">{i18next.t('decor.frontDesk', { ns: 'common', lng: locale })}</p>
          <h2>{t("pair.heading")}</h2>
          <p>{t("pair.intro")}</p>
        </div>
      </div>

      <form className="filter-bar" onSubmit={search}>
        <label>
          {t("pair.status")}
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t("pair.allStatuses")}</option>
            {[0, 1, 4, 5, 6].map((value) => <option key={value} value={value}>{reservationStatus(value, locale)}</option>)}
          </select>
        </label>
        <label>
          {t("pair.arrivalFrom")}
          <input type="date" value={startDate} disabled={status !== ''} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label>
          {t("pair.arrivalTo")}
          <input type="date" value={endDate} disabled={status !== ''} onChange={(event) => setEndDate(event.target.value)} />
        </label>
        <button className="primary-button">{t("pair.search")}</button>
        <button type="button" onClick={() => { setStatus(''); setStartDate(''); setEndDate(''); setFilters({ status: '', startDate: '', endDate: '' }) }}>{t("pair.reset")}</button>
      </form>

      <StatusMessage loading={loading} error={error} empty={!loading && !error && result.items.length === 0} />
      {!loading && result.items.length > 0 && (
        <div className="table-card">
          <div className="responsive-table">
            <table className="mobile-record-table">
              <thead><tr><th>{t("pair.booking")}</th><th>{t("pair.booker")}</th><th>{t("pair.roomDates")}</th><th>{t("pair.guests")}</th><th>{t("pair.source")}</th><th>{t("pair.amount")}</th><th>{t("pair.status")}</th><th /></tr></thead>
              <tbody>
                {result.items.map((booking) => (
                  <tr key={booking.id}>
                    <td data-label={t("pair.booking")}><strong>#{booking.id}</strong><small>{booking.reservedRoomNumber ? `${t("pair.room")} ${booking.reservedRoomNumber}` : t("pair.unassigned")}</small></td>
                    <td data-label={t("pair.booker")}><strong>{booking.bookerName || t("pair.noName")}</strong><small>{booking.bookerEmail || `Guest #${booking.bookerGuestProfileId ?? '—'}`}</small></td>
                    <td data-label={t("pair.roomDates")}><strong>{booking.roomTypeName || `Room Type #${booking.roomTypeId}`}</strong><small>{booking.checkInDate} → {booking.checkOutDate}</small></td>
                    <td data-label={t("pair.guests")}>{booking.guestCount}</td>
                    <td data-label={t("pair.source")}>{reservationSourceLabel(booking.reservationSource, locale)}</td>
                    <td data-label={t("pair.amount")}>{money(booking.totalPrice, 'CNY', locale)}</td>
                    <td data-label={t("pair.status")}><span className={`status-badge status-${booking.status}`}>{reservationStatus(booking.status, locale)}</span></td>
                    <td className="record-action"><Link className="text-link" to={`/reservations/${booking.id}`}>{t("pair.action")}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button disabled={result.page <= 1 || loading} onClick={() => void load(result.page - 1)}>{t("pair.previous")}</button>
            <span>{t("pair.page")} {result.page} · {t("pair.total")} {result.total} {t("pair.records")}</span>
            <button disabled={!result.hasNext || loading} onClick={() => void load(result.page + 1)}>{t("pair.next")}</button>
          </div>
        </div>
      )}
    </section>
  )
}
