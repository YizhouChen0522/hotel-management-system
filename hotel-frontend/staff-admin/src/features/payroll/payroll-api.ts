import { apiFetch } from '../../lib/api/client'
import type { Page } from '../workforce/workforce-api'

export type PayrollPeriod = {
  id: number
  periodStart: string
  periodEnd: string
  currency: string
  status: number
  policyId: number | null
  createdBy: number
  approvedBy: number | null
  approvedAt: string | null
  paidAt: string | null
  closedAt: string | null
  createTime: string
}

export type Payslip = {
  id: number
  payrollPeriodId: number
  employeeId: number
  compensationProfileId: number | null
  expenseId: number | null
  status: number
  blockedReason: string | null
  sourceChangeDetected: boolean
  payType: string | null
  currency: string
  rateSnapshot: number | null
  workedMinutes: number
  attendanceSessionCount: number
  attendanceAnomalyCount: number
  correctionFactCount: number
  paidLeaveAmount: number
  unpaidLeaveAmount: number
  basePay: number
  attendanceBasedPay: number
  paidLeavePay: number
  unpaidLeaveDeduction: number
  allowances: number
  bonuses: number
  manualDeductions: number
  otherAdjustments: number
  grossPay: number
  totalDeductions: number
  netPay: number
  calculatedAt: string
  approvedAt: string | null
  paidAt: string | null
}

export type PayrollAdjustment = {
  id: number
  payslipId: number
  adjustmentType: string
  direction: string
  amount: number
  reason: string
  createdBy: number
  createTime: string
}

export type PayrollPayment = {
  id: number
  payslipId: number
  amount: number
  paymentMethod: string
  expenseId: number
  postingBusinessDate: string
  paidAt: string
}

export type PayrollAction = {
  id: number
  periodId: number
  payslipId: number | null
  actionType: string
  actorUserId: number
  detail: string | null
  createTime: string
}

export type Compensation = {
  id: number
  employeeId: number
  payType: string
  currency: string
  baseAmount: number | null
  hourlyRate: number | null
  effectiveFrom: string
  effectiveTo: string | null
  status: number
}

export const periodStatus: Record<number, string> = {
  0: 'copy.awaiting.calculation', 1: 'copy.calculated',
  2: 'copy.approved.awaiting.payment', 3: 'copy.paid', 4: 'copy.closed',
}

export const payslipStatus: Record<number, string> = {
  0: 'copy.calculated', 1: 'copy.blocked',
  2: 'copy.approved.awaiting.payment', 3: 'copy.paid',
}

export function listPeriods(page: number, status: string) {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' })
  if (status) query.set('status', status)
  return apiFetch<Page<PayrollPeriod>>(`/api/payroll/periods?${query}`)
}

export function getPeriod(id: number) {
  return apiFetch<PayrollPeriod>(`/api/payroll/periods/${id}`)
}

export function listPayslips(id: number, page: number) {
  return apiFetch<Page<Payslip>>(`/api/payroll/periods/${id}/payslips?page=${page}`)
}

export function listHistory(id: number, page: number) {
  return apiFetch<Page<PayrollAction>>(`/api/payroll/periods/${id}/history?page=${page}`)
}

export function createPeriod(body: { periodStart: string; periodEnd: string; currency: string; employeeIds: number[]; requestKey: string }) {
  return apiFetch<PayrollPeriod>('/api/payroll/periods', { method: 'POST', body: JSON.stringify(body) })
}

export function periodAction(id: number, action: 'calculate' | 'approve' | 'close') {
  return apiFetch<PayrollPeriod>(`/api/payroll/periods/${id}/${action}`, { method: 'POST' })
}

export function getPayslip(id: number) {
  return apiFetch<Payslip>(`/api/payroll/payslips/${id}`)
}

export function listAdjustments(id: number) {
  return apiFetch<PayrollAdjustment[]>(`/api/payroll/payslips/${id}/adjustments`)
}

export function getPayment(id: number) {
  return apiFetch<PayrollPayment | null>(`/api/payroll/payslips/${id}/payment`)
}

export function addAdjustment(id: number, body: { type: string; direction: string; amount: number; reason: string; requestKey: string }) {
  return apiFetch<PayrollAdjustment>(`/api/payroll/payslips/${id}/adjustments`, { method: 'POST', body: JSON.stringify(body) })
}

export function payCash(id: number, requestKey: string) {
  return apiFetch<Payslip>(`/api/payroll/payslips/${id}/pay`, {
    method: 'POST',
    body: JSON.stringify({ method: 'CASH', requestKey }),
  })
}

export function createCompensation(body: { employeeId: number; payType: string; currency: string; baseAmount?: number; hourlyRate?: number; effectiveFrom: string; effectiveTo?: string; reason: string }) {
  return apiFetch<Compensation>('/api/payroll/compensations', { method: 'POST', body: JSON.stringify(body) })
}

export function compensationHistory(employeeId: number) {
  return apiFetch<Page<Compensation>>(`/api/payroll/compensations/${employeeId}`)
}
