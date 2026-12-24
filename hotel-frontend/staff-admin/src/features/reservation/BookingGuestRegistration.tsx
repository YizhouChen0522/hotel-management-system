import { useTranslation } from 'react-i18next'
import { useRef, useState, type FormEvent } from 'react'
import type { AddBookingGuestRequest } from '../../types/reservation'

interface Props {
  registeredCount: number
  guestCount: number
  hasPrimaryGuest: boolean
  disabled: boolean
  onRegister: (request: AddBookingGuestRequest) => Promise<boolean>
}

const emptyProfile = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  nationality: '',
  documentType: '',
  documentNumber: '',
}

export function BookingGuestRegistration({
  registeredCount,
  guestCount,
  hasPrimaryGuest,
  disabled,
  onRegister,
}: Props) {
  const t = useTranslation('common').t
  const [profile, setProfile] = useState(emptyProfile)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const isPrimary = !hasPrimaryGuest
  const isFull = registeredCount >= guestCount

  function update(field: keyof typeof emptyProfile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitLock.current || disabled || isFull) return

    submitLock.current = true
    setSubmitting(true)
    try {
      const saved = await onRegister({
        role: isPrimary ? 'PRIMARY' : 'ACCOMPANYING',
        profile: {
          firstName: profile.firstName.trim(),
          lastName: profile.lastName.trim(),
          phone: profile.phone.trim() || undefined,
          email: profile.email.trim() || undefined,
          nationality: profile.nationality.trim() || undefined,
          documentType: profile.documentType.trim() || undefined,
          documentNumber: profile.documentNumber.trim() || undefined,
        },
      })
      if (saved) setProfile(emptyProfile)
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  return (
    <article className="panel guest-registration">
      <div className="panel-heading">
        <div>
          <h3>{t('guest.heading')}</h3>
          <p>{t('guest.intro')}</p>
        </div>
        <strong>{registeredCount} / {guestCount}</strong>
      </div>
      {isFull ? (
        <p className="workflow-note">{t('guest.full')}</p>
      ) : (
        <form className="form-grid" onSubmit={(event) => void submit(event)}>
          <p className="wide guest-role-note">
            {t('guest.registering')}: {isPrimary ? t('guest.primary') : t('guest.accompanying')}
          </p>
          <label>
            {t('guest.firstName')} *
            <input required maxLength={80} value={profile.firstName} onChange={(event) => update('firstName', event.target.value)} />
          </label>
          <label>
            {t('guest.lastName')} *
            <input required maxLength={80} value={profile.lastName} onChange={(event) => update('lastName', event.target.value)} />
          </label>
          <label>
            {t('guest.phone')}
            <input type="tel" maxLength={30} value={profile.phone} onChange={(event) => update('phone', event.target.value)} />
          </label>
          <label>
            {t('guest.email')}
            <input type="email" maxLength={120} value={profile.email} onChange={(event) => update('email', event.target.value)} />
          </label>
          <label>
            {t('guest.nationality')} {isPrimary ? '*' : ''}
            <input required={isPrimary} maxLength={80} value={profile.nationality} onChange={(event) => update('nationality', event.target.value)} />
          </label>
          <label>
            {t('guest.documentType')} {isPrimary ? '*' : ''}
            <input required={isPrimary} maxLength={40} value={profile.documentType} onChange={(event) => update('documentType', event.target.value)} />
          </label>
          <label className="wide">
            {t('guest.documentNumber')} {isPrimary ? '*' : ''}
            <input required={isPrimary} maxLength={100} value={profile.documentNumber} onChange={(event) => update('documentNumber', event.target.value)} />
          </label>
          <div className="wide actions">
            <button className="primary-button" type="submit" disabled={disabled || submitting}>
              {submitting ? t('guest.saving') : t('guest.save')}
            </button>
          </div>
        </form>
      )}
    </article>
  )
}
