import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { employee, employeeAction, type Employee } from '../features/workforce/workforce-api'
import { useEmployeeText } from '../features/workforce/employee-messages'
import { useLocale } from '../i18n/useLocale'
import { formatHotelDateTime } from '../i18n/format'

export function EmployeeDetailPage() {
  const { locale } = useLocale()
  const t = useEmployeeText()
  const statusLabel = (value: number) => value === 0 ? t('disabled') : value === 1 ? t('active') : value === 2 ? t('pending') : value === 3 ? t('rejected') : String(value)
  const id = Number(useParams().id)
  const [record, setRecord] = useState<Employee | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    employee(id)
      .then((value) => { if (active) { setRecord(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(locale === 'en' ? t('detailFailed') : cause instanceof Error ? cause.message : t('detailFailed')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, reload, locale, t])

  async function act(action: 'approve' | 'reject' | 'disable' | 'enable') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await employeeAction(id, action)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(locale === 'en' ? t('actionFailed') : cause instanceof Error ? cause.message : t('actionFailed'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <p><Link to="/hr/employees">← {t('list')}</Link></p>
    {loading ? <p>{t('loading')}</p> : error && !record ? <p className="error-banner">{error}</p> : record && <>
      <div className="page-heading"><div><h1>{record.realName || record.username}</h1><p>{t('employee')} #{record.id}</p></div><button onClick={() => setReload((value) => value + 1)}>{t('refresh')}</button></div>
      <div className="form-grid"><p>{t('account')}: {record.username}</p><p>{t('status')}: {statusLabel(record.status)}</p><p>{t('role')}: {record.roles}</p><p>{t('department')}: {record.departmentName || t('noDepartment')}</p><p>{t('created')}: {formatHotelDateTime(record.createTime, locale)}</p><p>{t('updated')}: {formatHotelDateTime(record.updateTime, locale)}</p></div>
      <div className="actions">
        {record.status === 2 && <><button disabled={busy} onClick={() => void act('approve')}>{t('approve')}</button><button disabled={busy} onClick={() => void act('reject')}>{t('reject')}</button></>}
        {record.status === 1 && <button disabled={busy} onClick={() => void act('disable')}>{t('disableEmployee')}</button>}
        {record.status === 0 && <button disabled={busy} onClick={() => void act('enable')}>{t('reenable')}</button>}
      </div>
      {error && <p className="error-banner" role="alert">{error}</p>}
      <p className="notice">{t('auditNotice')}</p>
    </>}
  </section>
}
