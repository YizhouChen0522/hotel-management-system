import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import { listReservations } from '../features/reservation/reservation-api'
import { money, reservationStatus } from '../features/reservation/format'
import type { PageResult, Reservation } from '../types/reservation'
import { useLocale } from '../i18n/useLocale'
import { useReservationText } from '../features/reservation/reservation-messages'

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
  const t = useReservationText()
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
      setError(locale === 'en' ? t('loadFailed') : cause instanceof Error ? cause.message : t('loadFailed'))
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
      setError(t('datePair'))
      return
    }
    setFilters({ status, startDate, endDate })
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">FRONT DESK</p>
          <h2>{t('heading')}</h2>
          <p>{t('intro')}</p>
        </div>
      </div>

      <form className="filter-bar" onSubmit={search}>
        <label>
          {t('status')}
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t('allStatuses')}</option>
            {[0, 1, 4, 5, 6].map((value) => <option key={value} value={value}>{reservationStatus(value, locale)}</option>)}
          </select>
        </label>
        <label>
          {t('arrivalFrom')}
          <input type="date" value={startDate} disabled={status !== ''} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label>
          {t('arrivalTo')}
          <input type="date" value={endDate} disabled={status !== ''} onChange={(event) => setEndDate(event.target.value)} />
        </label>
        <button className="primary-button">{t('search')}</button>
        <button type="button" onClick={() => { setStatus(''); setStartDate(''); setEndDate(''); setFilters({ status: '', startDate: '', endDate: '' }) }}>{t('reset')}</button>
      </form>

      <StatusMessage loading={loading} error={error} empty={!loading && !error && result.items.length === 0} />
      {!loading && result.items.length > 0 && (
        <div className="table-card">
          <div className="responsive-table">
            <table className="mobile-record-table">
              <thead><tr><th>{t('booking')}</th><th>{t('booker')}</th><th>{t('roomDates')}</th><th>{t('guests')}</th><th>{t('source')}</th><th>{t('amount')}</th><th>{t('status')}</th><th /></tr></thead>
              <tbody>
                {result.items.map((booking) => (
                  <tr key={booking.id}>
                    <td data-label={t('booking')}><strong>#{booking.id}</strong><small>{booking.reservedRoomNumber ? `${t('room')} ${booking.reservedRoomNumber}` : t('unassigned')}</small></td>
                    <td data-label={t('booker')}><strong>{booking.bookerName || t('noName')}</strong><small>{booking.bookerEmail || `Guest #${booking.bookerGuestProfileId ?? '—'}`}</small></td>
                    <td data-label={t('roomDates')}><strong>{booking.roomTypeName || `Room Type #${booking.roomTypeId}`}</strong><small>{booking.checkInDate} → {booking.checkOutDate}</small></td>
                    <td data-label={t('guests')}>{booking.guestCount}</td>
                    <td data-label={t('source')}>{booking.reservationSource}</td>
                    <td data-label={t('amount')}>{money(booking.totalPrice, 'CNY', locale)}</td>
                    <td data-label={t('status')}><span className={`status-badge status-${booking.status}`}>{reservationStatus(booking.status, locale)}</span></td>
                    <td className="record-action"><Link className="text-link" to={`/reservations/${booking.id}`}>{t('action')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button disabled={result.page <= 1 || loading} onClick={() => void load(result.page - 1)}>{t('previous')}</button>
            <span>{t('page')} {result.page} · {t('total')} {result.total} {t('records')}</span>
            <button disabled={!result.hasNext || loading} onClick={() => void load(result.page + 1)}>{t('next')}</button>
          </div>
        </div>
      )}
    </section>
  )
}
