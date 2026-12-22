import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiFetch } from '../lib/api/client'
import { useLocale } from '../i18n/useLocale'
import { useSearchText } from '../features/front-desk/search-messages'

type SearchType = 'BOOKING' | 'STAY' | 'ROOM'

type SearchMatch = {
  type: SearchType
  id: number
  title: string
  detail: string
  path: string
}

export function StaffSearchPage() {
  const { locale } = useLocale()
  const t = useSearchText()
  const [type, setType] = useState<SearchType>('BOOKING')
  const [value, setValue] = useState('')
  const [match, setMatch] = useState<SearchMatch | null>(null)
  const [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const query = value.trim()
    if (!query) return
    setBusy(true)
    setError('')
    setMatch(null)
    setSearched(false)
    try {
      const params = new URLSearchParams({ type, value: query })
      const result = await apiFetch<SearchMatch | null>(`/api/staff/search?${params}`)
      setMatch(result)
      setSearched(true)
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 403
        ? t('noAccess')
        : locale === 'en' ? t('failure') : cause instanceof Error ? cause.message : t('failure'))
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <div className="page-heading">
      <div>
        <p className="kicker">FRONT DESK · SEARCH</p>
        <h2>{t('title')}</h2>
        <p>{t('intro')}</p>
      </div>
    </div>
    <form className="filter-bar" onSubmit={submit}>
      <label>{t('type')}
        <select value={type} onChange={(event) => {
          setType(event.target.value as SearchType)
          setMatch(null)
          setSearched(false)
        }}>
          <option value="BOOKING">Booking ID</option>
          <option value="STAY">Stay ID</option>
          <option value="ROOM">Room Number</option>
        </select>
      </label>
      <label>{t('value')}
        <input value={value} maxLength={50} required
          inputMode={type === 'ROOM' ? 'text' : 'numeric'}
          placeholder={type === 'ROOM' ? t('roomPlaceholder') : t('idPlaceholder')}
          onChange={(event) => {
            setValue(event.target.value)
            setMatch(null)
            setSearched(false)
          }} />
      </label>
      <button type="submit" className="primary-button" disabled={busy}>
        {busy ? t('searching') : t('search')}
      </button>
    </form>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {searched && !match && <p className="notice" role="status">{t('noMatch')}</p>}
    {match && <div className="panel">
      <h3>{match.title}</h3>
      <p>{match.detail}</p>
      <Link className="text-link" to={match.path}>{t('open')}</Link>
    </div>}
  </section>
}
