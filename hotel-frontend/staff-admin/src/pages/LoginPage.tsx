import { useTranslation } from 'react-i18next'
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { login } from '../features/auth/auth-api'
import { useAuth } from '../features/auth/auth-context'
import { LocaleSwitcher } from '../i18n/LocaleSwitcher'
import { displayError } from '../i18n/error-display'
import { parseLocale } from '../i18n/locale'

export function LoginPage() {
  const { t, i18n } = useTranslation('common')
  const locale = parseLocale(i18n.resolvedLanguage)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorCause, setErrorCause] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const { setSession } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const error = errorCause ? displayError(errorCause, t('login.error'), locale) : ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setErrorCause(null)
    try {
      setSession(await login({ email, password }))
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (cause) {
      setErrorCause(cause)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <LocaleSwitcher />
        <h1>{t('login.title')}</h1>
        <label>{t('login.email')}<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>{t('login.password')}<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button disabled={busy}>{busy ? t('login.busy') : t('login.submit')}</button>
      </form>
    </main>
  )
}
