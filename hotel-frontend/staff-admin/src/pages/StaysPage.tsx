import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusMessage } from '../components/StatusMessage'
import {
  getBooking,
  getRoom,
  getStayAssignments,
  listStays,
} from '../features/stay/stay-api'
import { dateTime } from '../features/reservation/format'
import { stayStatus } from '../features/stay/format'
import type { PageResult } from '../types/reservation'
import type { Stay, StayListRow } from '../types/stay'
import { useLocale } from '../i18n/useLocale'
import { useStayListText } from '../features/stay/stay-list-messages'

const empty: PageResult<Stay> = {
  items: [],
  page: 1,
  pageSize: 20,
  total: 0,
  hasNext: false,
  searchMode: false,
}

export function StaysPage() {
  const { locale } = useLocale()
  const t = useStayListText()
  const [result, setResult] = useState(empty)
  const [rows, setRows] = useState<StayListRow[]>([])
  const [status, setStatus] = useState('1')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (page: number, selectedStatus = status) => {
    setLoading(true)
    setError('')
    try {
      const pageResult = await listStays(
        page,
        20,
        selectedStatus === '' ? undefined : Number(selectedStatus),
      )
      const hydrated = await Promise.all(pageResult.items.map(async (stay) => {
        const [bookingResult, assignmentResult] = await Promise.allSettled([
          getBooking(stay.bookingId),
          getStayAssignments(stay.id),
        ])
        const assignments = assignmentResult.status === 'fulfilled' ? assignmentResult.value : []
        const assignment = assignments.find((item) => item.endTime == null) ?? assignments.at(-1) ?? null
        const roomResult = assignment ? await Promise.allSettled([getRoom(assignment.roomId)]) : []
        return {
          stay,
          booking: bookingResult.status === 'fulfilled' ? bookingResult.value : null,
          assignment,
          room: roomResult[0]?.status === 'fulfilled' ? roomResult[0].value : null,
        }
      }))
      setResult(pageResult)
      setRows(hydrated)
    } catch (cause) {
      setError(locale === 'en' ? t('loadFailed') : cause instanceof Error ? cause.message : t('loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [status, locale, t])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(1), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">IN-HOUSE OPERATIONS</p>
          <h2>{t('heading')}</h2>
          <p>{t('intro')}</p>
        </div>
      </div>

      <div className="filter-bar">
        <label>
          {t('status')}
          <select
            value={status}
            onChange={(event) => {
              const value = event.target.value
              setStatus(value)
              void load(1, value)
            }}
          >
            <option value="">{t('all')}</option>
            <option value="1">{t('inHouse')}</option>
            <option value="2">{t('checkedOut')}</option>
          </select>
        </label>
      </div>

      <StatusMessage loading={loading} error={error} empty={!loading && rows.length === 0} />
      {!loading && rows.length > 0 && (
        <div className="table-card">
          <div className="responsive-table">
            <table className="mobile-record-table">
              <thead>
                <tr><th>{t('stay')}</th><th>{t('guestBooker')}</th><th>{t('room')}</th><th>{t('planned')}</th><th>{t('actual')}</th><th>{t('status')}</th><th /></tr>
              </thead>
              <tbody>
                {rows.map(({ stay, booking, room }) => (
                  <tr key={stay.id}>
                    <td data-label={t('stay')}><strong>Stay #{stay.id}</strong><small>Booking #{stay.bookingId}</small></td>
                    <td data-label={t('guestBooker')}><strong>{booking?.bookerName || `Guest #${stay.primaryGuestId}`}</strong><small>{booking?.bookerEmail || t('detailGuest')}</small></td>
                    <td data-label={t('room')}><strong>{room ? `${t('room')} ${room.roomNumber}` : t('roomUnavailable')}</strong><small>{room?.roomTypeName || ''}</small></td>
                    <td data-label={t('planned')}>{booking ? <><strong>{booking.checkInDate}</strong><small>{t('to')} {booking.checkOutDate}</small></> : '—'}</td>
                    <td data-label={t('actual')}><strong>{dateTime(stay.actualCheckInTime, locale)}</strong><small>{stay.actualCheckOutTime ? `${t('departure')} ${dateTime(stay.actualCheckOutTime, locale)}` : t('notCheckedOut')}</small></td>
                    <td data-label={t('status')}><span className={`stay-badge stay-${stay.status}`}>{stayStatus(stay.status, locale)}</span></td>
                    <td className="record-action"><Link className="text-link" to={`/stays/${stay.id}`}>{t('view')}</Link></td>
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

