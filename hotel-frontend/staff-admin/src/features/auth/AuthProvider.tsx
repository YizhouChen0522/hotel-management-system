import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ApiError, apiFetch } from '../../lib/api/client'
import { AUTH_CHANGED_EVENT, clearSession, readSession, saveSession } from '../../lib/auth/session'
import type { AuthSession } from '../../types/auth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setState] = useState<AuthSession | null>(() => readSession())
  useEffect(() => {
    const sync = () => setState(readSession())
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(AUTH_CHANGED_EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  const logout = useCallback(async () => {
    const token = readSession()?.token
    if (!token) {
      clearSession()
      return
    }
    try {
      await apiFetch<void>('/api/internal/auth/logout', { method: 'POST' })
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearSession()
        return
      }
      throw reason
    }
    clearSession()
  }, [])
  return <AuthContext.Provider value={{ session, setSession: saveSession, logout }}>{children}</AuthContext.Provider>
}
