import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { apiFetch } from '../lib/api/client'

type TimeContext = {
  zoneId: string
  hotelDate: string
  businessDate: string
  businessDateStatus: string
  reason: string | null
}

const cmsLinks = [
  ['/cms/pages', '页面与区块'],
  ['/cms/media', '媒体库'],
  ['/cms/promotions', '促销内容'],
  ['/cms/navigation', '官网导航'],
  ['/cms/location', '酒店位置'],
  ['/cms/scenes', '3D 场景'],
] as const

export function StaffLayout() {
  const { session, logout } = useAuth()
  const [time, setTime] = useState<TimeContext | null>(null)
  const [timeError, setTimeError] = useState('')

  useEffect(() => {
    let active = true
    const refresh = () => apiFetch<TimeContext>('/api/admin/time-context')
      .then((value) => { if (active) { setTime(value); setTimeError('') } })
      .catch((reason: unknown) => { if (active) setTimeError(reason instanceof Error ? reason.message : '时间状态读取失败') })
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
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
        <div className="brand"><span>HOTEL</span><strong>Operations</strong></div>
        <nav className="primary-nav">
          <NavLink to="/" end>概览</NavLink>
          {canUseFrontDesk && <NavLink to="/reservations">预订管理</NavLink>}
          {canUseFrontDesk && <NavLink to="/stays">住宿与退房</NavLink>}
          {canUseFrontDesk && <NavLink to="/rooms">Room Board</NavLink>}
          {canUseFrontDesk && <NavLink to="/work-orders">维修工单</NavLink>}
          {canUseFrontDesk && <NavLink to="/tasks">员工任务</NavLink>}
          {canUseFrontDesk && <NavLink to="/housekeeping">客房清洁</NavLink>}
          {canUseFinance && <NavLink to="/finance">财务工作台</NavLink>}
          {canUseFinance && <NavLink to="/finance/ar">应收账款</NavLink>}
          {canUseExpenses && <NavLink to="/finance/expenses">费用管理</NavLink>}
          {canUseFinance && <NavLink to="/finance/deposit-settlements">Deposit Settlement</NavLink>}
          {canUseFinance && <NavLink to="/finance/gateway-settlements">网关结算</NavLink>}
          {canReviewRefunds && <NavLink to="/finance/refunds">退款审核</NavLink>}
          {canUseCashier && <NavLink to="/cashier">收银班次</NavLink>}
          {canManageEmployees && <NavLink to="/hr/employees">员工管理</NavLink>}
          {canUseWorkforce && <NavLink to="/hr/attendance">考勤</NavLink>}
          {canUseWorkforce && <NavLink to="/hr/leaves">请假</NavLink>}
          {canReadPayroll && <NavLink to="/hr/payroll">工资管理</NavLink>}
          {canUseCms && <NavLink to="/cms">官网内容 CMS</NavLink>}
        </nav>
        {canUseCms && (
          <div className="sidebar-section">
            <p>CMS 工具</p>
            <nav className="secondary-nav">
              {cmsLinks.map(([path, label]) => <NavLink key={path} to={path}>{label}</NavLink>)}
            </nav>
          </div>
        )}
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div><small>当前员工</small><strong>{session?.user.realName || session?.user.username}</strong></div>
          <span className="role-chip">{session?.roles.join(' · ')}</span>
          <button type="button" onClick={logout}>退出登录</button>
        </header>
        <div className={`time-context ${time?.businessDateStatus !== 'CURRENT' ? 'time-context-alert' : ''}`} role="status">
          {time ? <>
            <span>酒店日期 {time.hotelDate} · {time.zoneId}</span>
            <span>营业日期 {time.businessDate} · {time.businessDateStatus}</span>
            {time.reason && <span>{time.reason}</span>}
          </> : <span>{timeError || '正在读取酒店时间…'}</span>}
        </div>
        <main><Outlet /></main>
      </div>
    </div>
  )
}
