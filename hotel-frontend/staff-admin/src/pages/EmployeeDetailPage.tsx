import { displayError } from '../i18n/error-display'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { employee, employeeAction, type Employee } from '../features/workforce/workforce-api'

import { useLocale } from '../i18n/useLocale'
import { rolesLabel } from '../i18n/business-labels'
import { formatHotelDateTime } from '../i18n/format'

export function EmployeeDetailPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.workforce.employee_messages').t
  const statusLabel = (value: number) => value === 0 ? t("pair.disabled") : value === 1 ? t("pair.active") : value === 2 ? t("pair.pending") : value === 3 ? t("pair.rejected") : String(value)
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
      .catch((cause: unknown) => { if (active) setError(displayError(cause, t("pair.detailFailed"), locale)) })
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
      setError(displayError(cause, t("pair.actionFailed"), locale))
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <p><Link to="/hr/employees">← {t("pair.list")}</Link></p>
    {loading ? <p>{t("pair.loading")}</p> : error && !record ? <p className="error-banner">{error}</p> : record && <>
      <div className="page-heading"><div><h1>{record.realName || record.username}</h1><p>{t("pair.employee")} #{record.id}</p></div><button onClick={() => setReload((value) => value + 1)}>{t("pair.refresh")}</button></div>
      <div className="form-grid"><p>{t("pair.account")}: {record.username}</p><p>{t("pair.status")}: {statusLabel(record.status)}</p><p>{t("pair.role")}: {rolesLabel(record.roles, locale)}</p><p>{t("pair.department")}: {record.departmentName || t("pair.noDepartment")}</p><p>{t("pair.created")}: {formatHotelDateTime(record.createTime, locale)}</p><p>{t("pair.updated")}: {formatHotelDateTime(record.updateTime, locale)}</p></div>
      <div className="actions">
        {record.status === 2 && <><button disabled={busy} onClick={() => void act('approve')}>{t("pair.approve")}</button><button disabled={busy} onClick={() => void act('reject')}>{t("pair.reject")}</button></>}
        {record.status === 1 && <button disabled={busy} onClick={() => void act('disable')}>{t("pair.disableEmployee")}</button>}
        {record.status === 0 && <button disabled={busy} onClick={() => void act('enable')}>{t("pair.reenable")}</button>}
      </div>
      {error && <p className="error-banner" role="alert">{error}</p>}
      <p className="notice">{t("pair.auditNotice")}</p>
    </>}
  </section>
}
