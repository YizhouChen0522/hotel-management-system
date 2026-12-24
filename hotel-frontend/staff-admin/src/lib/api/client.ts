import { clearSession, readSession } from '../auth/session'
import type { ApiResult } from '../../types/auth'
import { readLocale } from '../../i18n/locale'
import { businessErrorText } from '../../i18n/business-errors'

const BASE_URL = (import.meta.env.VITE_BACKEND_BASE_URL?.trim() || '').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly errorCode: string | null
  readonly errorParams: Record<string, unknown> | null
  readonly rawMessage: string
  constructor(message: string, status: number, errorCode?: string | null, errorParams?: Record<string, unknown> | null) {
    super(businessErrorText(errorCode, readLocale(), errorParams) || message)
    this.status = status
    this.errorCode = errorCode || null
    this.errorParams = errorParams || null
    this.rawMessage = message
  }
}

export function resolveApiUrl(path: string) { return `${BASE_URL}${path}` }

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readSession()?.token
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${BASE_URL}${path}`, { ...init, headers })
  if (response.status === 401) clearSession()
  let result: ApiResult<T> | null = null
  try { result = await response.json() as ApiResult<T> } catch { /* handled below */ }
  if (result?.code === 401) clearSession()
  if (!response.ok || !result || result.code !== 200) {
    throw new ApiError(
      result?.message || 'Request failed',
      response.status || result?.code || 500,
      result?.errorCode,
      result?.errorParams,
    )
  }
  return result.data
}
