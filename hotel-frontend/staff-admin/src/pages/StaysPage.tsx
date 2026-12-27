import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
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
  const t = useTranslation('features.stay.stay_list_messages').t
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
      setError(displayError(cause, t("pair.loadFailed"), locale))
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
          <p className="kicker">{i18next.t('decor.inHouseOperations', { ns: 'common', lng: locale })}</p>
          <h2>{t("pair.heading")}</h2>
          <p>{t("pair.intro")}</p>
        </div>
      </div>

      <div className="filter-bar">
        <label>
          {t("pair.status")}
          <select
            value={status}
            onChange={(event) => {
              const value = event.target.value
              setStatus(value)
              void load(1, value)
            }}
          >
            <option value="">{t("pair.all")}</option>
            <option value="1">{t("pair.inHouse")}</option>
            <option value="2">{t("pair.checkedOut")}</option>
          </select>
        </label>
      </div>

      <StatusMessage loading={loading} error={error} empty={!loading && rows.length === 0} />
      {!loading && rows.length > 0 && (
        <div className="table-card">
          <div className="responsive-table">
            <table className="mobile-record-table">
              <thead>
                <tr><th>{t("pair.stay")}</th><th>{t("pair.guestBooker")}</th><th>{t("pair.room")}</th><th>{t("pair.planned")}</th><th>{t("pair.actual")}</th><th>{t("pair.status")}</th><th /></tr>
              </thead>
              <tbody>
                {rows.map(({ stay, booking, room }) => (
                  <tr key={stay.id}>
                    <td data-label={t("pair.stay")}><strong>{i18next.t('label.stay', { ns: 'common', lng: locale })} #{stay.id}</strong><small>{i18next.t('label.booking', { ns: 'common', lng: locale })} #{stay.bookingId}</small></td>
                    <td data-label={t("pair.guestBooker")}><strong>{booking?.bookerName || `Guest #${stay.primaryGuestId}`}</strong><small>{booking?.bookerEmail || t("pair.detailGuest")}</small></td>
                    <td data-label={t("pair.room")}><strong>{room ? `${t("pair.room")} ${room.roomNumber}` : t("pair.roomUnavailable")}</strong><small>{room?.roomTypeName || ''}</small></td>
                    <td data-label={t("pair.planned")}>{booking ? <><strong>{booking.checkInDate}</strong><small>{t("pair.to")} {booking.checkOutDate}</small></> : '—'}</td>
                    <td data-label={t("pair.actual")}><strong>{dateTime(stay.actualCheckInTime, locale)}</strong><small>{stay.actualCheckOutTime ? `${t("pair.departure")} ${dateTime(stay.actualCheckOutTime, locale)}` : t("pair.notCheckedOut")}</small></td>
                    <td data-label={t("pair.status")}><span className={`stay-badge stay-${stay.status}`}>{stayStatus(stay.status, locale)}</span></td>
                    <td className="record-action"><Link className="text-link" to={`/stays/${stay.id}`}>{t("pair.view")}</Link></td>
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

