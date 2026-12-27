import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './auth-context'
import { hasRoleAccess } from './role-access'

export function AuthGuard() {
  const { session } = useAuth()
  const location = useLocation()
  return session ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
}

export function GuestGuard() {
  return useAuth().session ? <Navigate to="/" replace /> : <Outlet />
}

export function RoleGuard({ allowed }: { allowed: string[] }) {
  const { session } = useAuth()
  return hasRoleAccess(session?.roles, allowed) ? <Outlet /> : <Navigate to="/" replace />
}
