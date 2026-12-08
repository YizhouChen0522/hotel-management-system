import { apiFetch } from '../../lib/api/client'

export type Page<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
  hasNext: boolean
}

export type Employee = {
  id: number
  departmentId: number | null
  departmentName: string | null
  username: string
  realName: string | null
  roles: string
  status: number
  createTime: string
  updateTime: string
}

export type AttendanceSession = {
  id: number
  employeeId: number
  status: number
  effectiveCheckIn: string
  effectiveCheckOut: string | null
  workedSeconds: number | null
  exceptionCode: string | null
}

export type AttendanceCorrection = {
  id: number
  employeeId: number
  sessionId: number | null
  correctionType: string
  requestedCheckIn: string | null
  requestedCheckOut: string | null
  reason: string
  status: number
  approverUserIdSnapshot: number | null
  approvalRoute: string | null
  decisionNote: string | null
}

export type LeaveType = {
  id: number
  name: string
  unit: string
  requiresBalance: number
  requiresAttachment: number
  active: number
}

export type LeaveRequest = {
  id: number
  employeeId: number
  approverUserIdSnapshot: number | null
  leaveTypeId: number
  startAt: string
  endAt: string
  requestedAmount: number
  reason: string
  attachmentReference?: string
  status: number
  approvalRoute: string | null
  decisionNote: string | null
  createTime: string
  submittedAt: string | null
}

export function params(values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.toString()
}

export function employees(filters: { query: string; role: string; status: string; page: number }) {
  return apiFetch<Page<Employee>>(`/api/workforce/employees?${params(filters)}`)
}

export function employee(id: number) {
  return apiFetch<Employee>(`/api/workforce/employees/${id}`)
}

export function employeeAction(id: number, action: 'approve' | 'reject' | 'disable' | 'enable') {
  return apiFetch<void>(`/api/admin/users/${id}/${action}`, { method: 'POST' })
}

export function myAttendance(page: number, from?: string, to?: string) {
  return apiFetch<Page<AttendanceSession>>(`/api/workforce/attendance/mine?${params({ page, from, to })}`)
}

export function teamAttendance(page: number, employeeId?: string, from?: string, to?: string) {
  return apiFetch<Page<AttendanceSession>>(`/api/workforce/attendance?${params({ page, employeeId, from, to })}`)
}

export function currentAttendance() {
  return apiFetch<AttendanceSession | null>('/api/workforce/attendance/current')
}

export function punch(action: 'check-in' | 'check-out', requestKey: string) {
  return apiFetch<AttendanceSession>(`/api/workforce/attendance/${action}`, {
    method: 'POST',
    headers: { 'X-Request-Key': requestKey },
  })
}

export function corrections(page: number, pendingForMe: boolean) {
  return apiFetch<Page<AttendanceCorrection>>(`/api/workforce/attendance/corrections?${params({ page, pendingForMe: String(pendingForMe) })}`)
}

export function createCorrection(body: {
  sessionId?: number
  correctionType: string
  requestedCheckIn?: string
  requestedCheckOut?: string
  reason: string
  requestKey: string
}) {
  return apiFetch<AttendanceCorrection>('/api/workforce/attendance/corrections', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function correctionAction(id: number, action: 'claim' | 'approve' | 'reject', note?: string) {
  return apiFetch<AttendanceCorrection>(`/api/workforce/attendance/corrections/${id}/${action}`, {
    method: 'POST',
    body: action === 'claim' ? undefined : JSON.stringify({ note }),
  })
}

export function leaveTypes() {
  return apiFetch<Page<LeaveType>>('/api/workforce/leave-types?pageSize=100')
}

export function myLeaves(page: number, status?: string) {
  return apiFetch<Page<LeaveRequest>>(`/api/workforce/leaves/mine?${params({ page, status })}`)
}

export function pendingLeaves(page: number) {
  return apiFetch<Page<LeaveRequest>>(`/api/workforce/leaves/pending-approval?page=${page}`)
}

export function createLeave(body: {
  leaveTypeId: number
  startAt: string
  endAt: string
  requestedAmount: number
  reason: string
  attachmentReference?: string
  requestKey: string
}) {
  return apiFetch<LeaveRequest>('/api/workforce/leaves', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function leaveAction(id: number, action: 'submit' | 'claim' | 'approve' | 'reject' | 'cancel', note?: string) {
  const body = action === 'reject' || action === 'approve'
    ? { note }
    : action === 'cancel' ? { reason: note } : undefined
  return apiFetch<LeaveRequest>(`/api/workforce/leaves/${id}/${action}`, {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  })
}
