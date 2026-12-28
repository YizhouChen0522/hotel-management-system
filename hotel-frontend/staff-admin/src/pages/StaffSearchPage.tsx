import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiFetch } from '../lib/api/client'
import { useLocale } from '../i18n/useLocale'

type SearchType = 'BOOKING' | 'STAY' | 'ROOM'

type SearchMatch = {
  type: SearchType
  id: number
  title: string
  detail: string
  path: string
  checkInDate?: string | null
  checkOutDate?: string | null
  bookingId?: number | null
  roomNumber?: string | null
  roomTypeName?: string | null
  floor?: number | null
}

export function StaffSearchPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.front_desk.search_messages').t
  const [type, setType] = useState<SearchType>('BOOKING')
  const [value, setValue] = useState('')
  const [match, setMatch] = useState<SearchMatch | null>(null)
  const [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorCause, setErrorCause] = useState<unknown>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const query = value.trim()
    if (!query) return
    setBusy(true)
    setErrorCause(null)
    setMatch(null)
    setSearched(false)
    try {
      const params = new URLSearchParams({ type, value: query })
      const result = await apiFetch<SearchMatch | null>(`/api/staff/search?${params}`)
      setMatch(result)
      setSearched(true)
    } catch (cause) {
      setErrorCause(cause)
    } finally {
      setBusy(false)
    }
  }

  const error = errorCause === null
    ? ''
    : errorCause instanceof ApiError && errorCause.status === 403
      ? t('pair.noAccess')
      : displayError(errorCause, t('pair.failure'), locale)

  function renderMatchTitle(item: SearchMatch): string {
    if (item.type === 'BOOKING') {
      return t('match.bookingTitle', { id: item.id })
    }
    if (item.type === 'STAY') {
      return t('match.stayTitle', { id: item.id })
    }
    if (item.type === 'ROOM' && item.roomNumber) {
      return t('match.roomTitle', { roomNumber: item.roomNumber })
    }
    return item.title
  }

  function renderMatchDetail(item: SearchMatch): string {
    if (item.type === 'BOOKING' && item.checkInDate && item.checkOutDate) {
      return t('match.bookingDetail', {
        checkInDate: item.checkInDate,
        checkOutDate: item.checkOutDate,
      })
    }
    if (item.type === 'STAY' && item.bookingId != null) {
      return t('match.stayDetail', { bookingId: item.bookingId })
    }
    if (item.type === 'ROOM' && item.roomTypeName != null && item.floor != null) {
      return t('match.roomDetail', {
        roomTypeName: item.roomTypeName,
        floor: item.floor,
      })
    }
    return item.detail
  }

  return <section>
    <div className="page-heading">
      <div>
        <p className="kicker">{i18next.t('decor.search', { ns: 'common', lng: locale })}</p>
        <h2>{t('pair.title')}</h2>
        <p>{t('pair.intro')}</p>
      </div>
    </div>
    <form className="filter-bar" onSubmit={submit}>
      <label>{t('pair.type')}
        <select value={type} onChange={(event) => {
          setType(event.target.value as SearchType)
          setMatch(null)
          setSearched(false)
        }}>
          <option value="BOOKING">{i18next.t('label.booking', { ns: 'common', lng: locale })} ID</option>
          <option value="STAY">{i18next.t('label.stay', { ns: 'common', lng: locale })} ID</option>
          <option value="ROOM">{i18next.t('label.roomNumber', { ns: 'common', lng: locale })}</option>
        </select>
      </label>
      <label>{t('pair.value')}
        <input value={value} maxLength={50} required
          inputMode={type === 'ROOM' ? 'text' : 'numeric'}
          placeholder={type === 'ROOM' ? t('pair.roomPlaceholder') : t('pair.idPlaceholder')}
          onChange={(event) => {
            setValue(event.target.value)
            setMatch(null)
            setSearched(false)
          }} />
      </label>
      <button type="submit" className="primary-button" disabled={busy}>
        {busy ? t('pair.searching') : t('pair.search')}
      </button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {searched && !match && <p className="notice" role="status">{t('pair.noMatch')}</p>}
    {match && <div className="panel">
      <h3>{renderMatchTitle(match)}</h3>
      <p>{renderMatchDetail(match)}</p>
      <Link className="text-link" to={match.path}>{t('pair.open')}</Link>
    </div>}
  </section>
}
