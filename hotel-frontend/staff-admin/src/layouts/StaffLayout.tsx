import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { apiFetch } from '../lib/api/client'
import { LocaleSwitcher } from '../i18n/LocaleSwitcher'
import { businessDateStatusLabel, roleLabel, timeContextReasonLabel } from '../i18n/business-labels'

type TimeContext = {
  zoneId: string
  hotelDate: string
  businessDate: string
  businessDateStatus: string
  reason: string | null
  reasonCode?: string | null
  reasonParams?: Record<string, unknown> | null
}

export function StaffLayout() {
  const { session, logout } = useAuth()
  const { t, i18n } = useTranslation('common')
  const locale = i18n.language === 'en' ? 'en' : 'zh-CN'
  const [time, setTime] = useState<TimeContext | null>(null)
  const [timeError, setTimeError] = useState('')

  useEffect(() => {
    let active = true
    const refresh = () => apiFetch<TimeContext>('/api/admin/time-context')
      .then((value) => { if (active) { setTime(value); setTimeError('') } })
      .catch(() => { if (active) setTimeError(t('layout.timeError')) })
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [t])
  const canUseCms = session?.roles.some((role) => ['MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canUseFrontDesk = session?.roles.some((role) => ['STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canUseFinance = session?.roles.some((role) => ['FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canUseExpenses = session?.roles.some((role) => ['FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canReviewRefunds = session?.roles.some((role) => ['FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canUseCashier = session?.roles.some((role) => ['STAFF', 'MANAGER', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canManageEmployees = session?.roles.some((role) => ['HR_ADMIN', 'MANAGER', 'OWNER', 'SUPER_ADMIN'].includes(role))
  const canUseWorkforce = session?.roles.some((role) => ['STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN', 'HR_ADMIN', 'FINANCE'].includes(role))
  const canReadPayroll = session?.roles.some((role) => ['HR_ADMIN', 'FINANCE', 'OWNER', 'SUPER_ADMIN'].includes(role))

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span>HOTEL</span><strong>{t('label.operations')}</strong></div>
        <nav className="primary-nav">
          <NavLink to="/" end>{t('nav.overview')}</NavLink>
          {canUseFrontDesk && <NavLink to="/search">{t('nav.search')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/reservations">{t('nav.reservations')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/stays">{t('nav.stays')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/rooms">{t('nav.rooms')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/rooms/timeline">{t('nav.timeline')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/work-orders">{t('nav.workOrders')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/tasks">{t('nav.tasks')}</NavLink>}
          {canUseFrontDesk && <NavLink to="/housekeeping">{t('nav.housekeeping')}</NavLink>}
          {canUseFinance && <NavLink to="/finance">{t('nav.finance')}</NavLink>}
          {canUseFinance && <NavLink to="/finance/ar">{t('nav.ar')}</NavLink>}
          {canUseExpenses && <NavLink to="/finance/expenses">{t('nav.expenses')}</NavLink>}
          {canUseFinance && <NavLink to="/finance/deposit-settlements">{t('nav.depositSettlements')}</NavLink>}
          {canUseFinance && <NavLink to="/finance/gateway-settlements">{t('nav.gatewaySettlements')}</NavLink>}
          {canReviewRefunds && <NavLink to="/finance/refunds">{t('nav.refunds')}</NavLink>}
          {canUseCashier && <NavLink to="/cashier">{t('nav.cashier')}</NavLink>}
          {canManageEmployees && <NavLink to="/hr/employees">{t('nav.employees')}</NavLink>}
          {canUseWorkforce && <NavLink to="/hr/attendance">{t('nav.attendance')}</NavLink>}
          {canUseWorkforce && <NavLink to="/hr/leaves">{t('nav.leaves')}</NavLink>}
          {canReadPayroll && <NavLink to="/hr/payroll">{t('nav.payroll')}</NavLink>}
          {canUseCms && <NavLink to="/cms">{t('nav.cms')}</NavLink>}
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div><small>{t('layout.currentEmployee')}</small><strong>{session?.user.realName || session?.user.username}</strong></div>
          <span className="role-chip">{session?.roles.map((role) => roleLabel(role, locale)).join(' · ')}</span>
          <LocaleSwitcher />
          <button type="button" onClick={logout}>{t('layout.logout')}</button>
        </header>
        <div className={`time-context ${time?.businessDateStatus !== 'CURRENT' ? 'time-context-alert' : ''}`} role="status">
          {time ? <>
            <span>{t('layout.hotelDate')} {time.hotelDate} · {time.zoneId}</span>
            <span>{t('layout.businessDate')} {time.businessDate} · {businessDateStatusLabel(time.businessDateStatus, locale)}</span>
            {(time.reasonCode || time.reason) && <span>{timeContextReasonLabel(time.reasonCode, time.reasonParams, time.reason, locale)}</span>}
          </> : <span>{timeError || t('layout.loadingTime')}</span>}
        </div>
        <main><Outlet /></main>
      </div>
    </div>
  )
}
