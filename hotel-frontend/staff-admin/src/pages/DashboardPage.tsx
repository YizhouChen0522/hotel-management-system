import { Navigate } from 'react-router-dom'
import { useAuth } from '../features/auth/auth-context'
import { hasRoleAccess } from '../features/auth/role-access'
import { FrontDeskDashboardPage } from '../features/front-desk/FrontDeskDashboardPage'

export function DashboardPage() {
  const { session } = useAuth()
  const roles = session?.roles
  if (hasRoleAccess(roles, ['STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN'])) {
    return <FrontDeskDashboardPage />
  }
  if (hasRoleAccess(roles, ['FINANCE', 'OWNER', 'SUPER_ADMIN'])) {
    return <Navigate to="/finance" replace />
  }
  if (hasRoleAccess(roles, ['HR_ADMIN', 'MANAGER', 'OWNER', 'SUPER_ADMIN'])) {
    return <Navigate to="/hr/employees" replace />
  }
  return <Navigate to="/hr/attendance" replace />
}
