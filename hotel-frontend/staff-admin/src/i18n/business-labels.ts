import { i18next } from './instance'
import type { Locale } from './locale'

const roleKeys: Record<string, string> = {
  STAFF: 'role.staff',
  MANAGER: 'role.manager',
  FINANCE: 'role.finance',
  HR_ADMIN: 'role.hrAdmin',
  OWNER: 'role.owner',
  SUPER_ADMIN: 'role.superAdmin',
}

const guestRoleKeys: Record<string, string> = {
  PRIMARY: 'guestRole.primary',
  ACCOMPANYING: 'guestRole.accompanying',
}

const businessDateKeys: Record<string, string> = {
  CURRENT: 'businessDate.current',
  STALE: 'businessDate.stale',
  BLOCKED: 'businessDate.blocked',
}

const financeSourceKeys: Record<string, string> = {
  CASH_HANDOVER: 'financeSource.cashHandover',
  GATEWAY_SETTLEMENT_BATCH: 'financeSource.gatewayBatch',
  DEPOSIT_SETTLEMENT: 'financeSource.depositSettlement',
  FOLIO_REFUND: 'financeSource.folioRefund',
  AR_PAYMENT: 'financeSource.arPayment',
  EXPENSE_PAYMENT: 'financeSource.expensePayment',
  PAYROLL_PAYMENT: 'financeSource.payrollPayment',
  DEPOSIT_PAYMENT: 'financeSource.depositPayment',
  DEPOSIT_REFUND: 'financeSource.depositRefund',
  FOLIO_PAYMENT: 'financeSource.folioPayment',
  FOLIO_TRANSFER: 'financeSource.folioTransfer',
}

const financeStatusKeys: Record<string, string> = {
  OPEN: 'financeStatus.open',
  SHORT: 'financeStatus.short',
  EXCEPTION: 'financeStatus.exception',
  MISMATCH: 'financeStatus.mismatch',
  PENDING: 'financeStatus.pending',
  COMPLETED: 'financeStatus.completed',
  FAILED: 'financeStatus.failed',
}

const financeDirectionKeys: Record<string, string> = {
  IN: 'financeDirection.in',
  OUT: 'financeDirection.out',
  CREDIT: 'financeDirection.credit',
  DEBIT: 'financeDirection.debit',
  INTERNAL_TRANSFER: 'financeDirection.internalTransfer',
}

const fundingKeys: Record<string, string> = {
  WALLET: 'funding.wallet',
  CASH: 'funding.cash',
  CARD: 'funding.card',
  CREDIT_CARD: 'payment.creditCard',
  DEBIT_CARD: 'payment.debitCard',
  ONLINE: 'payment.online',
  OTHER: 'payment.other',
  MOCK: 'funding.mock',
  MIXED: 'funding.mixed',
  UNKNOWN: 'funding.unknown',
  ORIGINAL_SOURCE: 'funding.originalSource',
}

const settlementKeys: Record<string, string> = {
  REFUND: 'settlement.refund',
  FORFEIT: 'settlement.forfeit',
}

const folioStatusKeys: Record<string, string> = {
  '0': 'folioStatus.pending',
  '1': 'folioStatus.completed',
  '2': 'folioStatus.refundPending',
}

const paymentStatusKeys: Record<string, string> = {
  SUCCEEDED: 'paymentStatus.succeeded',
  SUCCESS: 'paymentStatus.succeeded',
  PENDING: 'paymentStatus.pending',
  FAILED: 'paymentStatus.failed',
  REFUNDED: 'paymentStatus.refunded',
}

const arEntryKeys: Record<string, string> = {
  FOLIO_TRANSFER: 'arEntry.folioTransfer',
  PAYMENT: 'arEntry.payment',
}

const arAccountKeys: Record<string, string> = {
  COMPANY: 'arAccount.company',
  TRAVEL_AGENCY: 'arAccount.travelAgency',
  OTA: 'arAccount.ota',
  GOVERNMENT: 'arAccount.government',
  CONTRACT_ACCOUNT: 'arAccount.contract',
  OTHER: 'arAccount.other',
}

const arAccountStatusKeys: Record<string, string> = {
  ACTIVE: 'status.active',
  INACTIVE: 'status.inactive',
}

const folioItemKeys: Record<string, string> = {
  ROOM_CHARGE: 'folioItem.roomCharge',
  SERVICE_CHARGE: 'folioItem.serviceCharge',
  DAMAGE_CHARGE: 'folioItem.damageCharge',
  ADJUSTMENT: 'folioItem.adjustment',
}

const cashierStatusKeys: Record<string, string> = {
  ACTIVE: 'cashierStatus.active',
  OPEN: 'cashierStatus.open',
  CLOSING: 'cashierStatus.closing',
  CLOSED: 'cashierStatus.closed',
  REVIEW_REQUIRED: 'cashierStatus.reviewRequired',
  COMPLETED: 'cashierStatus.completed',
  INACTIVE: 'cashierStatus.inactive',
}

const cashMovementKeys: Record<string, string> = {
  DEPOSIT_PAYMENT: 'cashMovement.depositPayment',
  DEPOSIT_REFUND: 'cashMovement.depositRefund',
  AR_PAYMENT: 'cashMovement.arPayment',
  EXPENSE_PAYMENT: 'cashMovement.expensePayment',
  EXPENSE_REVERSAL: 'cashMovement.expenseReversal',
  PAYROLL_PAYMENT: 'cashMovement.payrollPayment',
  FINANCE_REPLENISHMENT: 'cashMovement.replenishment',
  FINANCE_WITHDRAWAL: 'cashMovement.withdrawal',
}

const reservationSourceKeys: Record<string, string> = {
  CUSTOMER_PORTAL: 'reservationSource.customerPortal',
  STAFF_DIRECT: 'reservationSource.staffDirect',
  WALK_IN: 'reservationSource.walkIn',
}

const financialStatusKeys: Record<string, string> = {
  '0': 'financialStatus.pending',
  '1': 'financialStatus.completed',
}

const expenseCategoryKeys: Record<string, string> = {
  MAINTENANCE: 'expenseCategory.maintenance',
  SUPPLIES: 'expenseCategory.supplies',
  UTILITIES: 'expenseCategory.utilities',
  TAX: 'expenseCategory.tax',
  VENDOR: 'expenseCategory.vendor',
  OTHER: 'expenseCategory.other',
}

const expenseReversalKeys: Record<string, string> = {
  '0': 'expenseReversal.pending',
  '1': 'expenseReversal.approved',
  '2': 'expenseReversal.rejected',
}

const attendanceCorrectionKeys: Record<string, string> = {
  MISSING_CHECK_IN: 'attendanceCorrection.missingCheckIn',
  MISSING_CHECK_OUT: 'attendanceCorrection.missingCheckOut',
  ADJUST_CHECK_IN: 'attendanceCorrection.adjustCheckIn',
  ADJUST_CHECK_OUT: 'attendanceCorrection.adjustCheckOut',
}

const payTypeKeys: Record<string, string> = {
  MONTHLY: 'payType.monthly',
  HOURLY: 'payType.hourly',
}

const payrollAdjustmentKeys: Record<string, string> = {
  BONUS: 'payrollAdjustment.bonus',
  ALLOWANCE: 'payrollAdjustment.allowance',
  DEDUCTION: 'payrollAdjustment.deduction',
  REIMBURSEMENT: 'payrollAdjustment.reimbursement',
  OTHER: 'payrollAdjustment.other',
}

const payrollDirectionKeys: Record<string, string> = {
  ADD: 'payrollDirection.add',
  DEDUCT: 'payrollDirection.deduct',
}

const payrollEventKeys: Record<string, string> = {
  COMPENSATION_CREATED: 'payrollEvent.compensationCreated',
  COMPENSATION_CHANGED: 'payrollEvent.compensationChanged',
  PAYROLL_POLICY_ACTIVATED: 'payrollEvent.policyActivated',
  PAYROLL_PERIOD_CREATED: 'payrollEvent.periodCreated',
  PAYROLL_CALCULATED: 'payrollEvent.calculated',
  PAYSLIP_CALCULATED: 'payrollEvent.payslipCalculated',
  PAYSLIP_BLOCKED: 'payrollEvent.payslipBlocked',
  ADJUSTMENT_ADDED: 'payrollEvent.adjustmentAdded',
  PAYROLL_APPROVED: 'payrollEvent.approved',
  PAYROLL_PAYMENT_CONFIRMED: 'payrollEvent.paymentConfirmed',
  PAYROLL_CLOSED: 'payrollEvent.closed',
}

const taskTypeKeys: Record<number, string> = {
  0: 'copy.checkout.turnover',
  1: 'copy.general.task',
  3: 'copy.work.order',
  4: 'copy.in.house.cleaning',
  5: 'copy.room.repair',
  6: 'copy.guest.service',
}

const gatewayStatusKeys: Record<string, string> = {
  PROCESSING: 'pair.PROCESSING',
  SETTLED: 'pair.SETTLED',
  MATCHED: 'pair.MATCHED',
  MISMATCH: 'pair.MISMATCH',
  MISSING: 'pair.MISSING',
  EXCEPTION: 'pair.EXCEPTION',
  COMPLETED: 'pair.COMPLETED',
}

function label(keys: Record<string, string>, value: string, locale: Locale): string {
  const key = keys[value]
  if (key) return i18next.t(key, { ns: 'common', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped business label: ${value}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value })
}

export const roleLabel = (value: string, locale: Locale) => label(roleKeys, value, locale)
export const guestRoleLabel = (value: string, locale: Locale) => label(guestRoleKeys, value, locale)
export const rolesLabel = (value: string, locale: Locale) => value.split(/[,/]/)
  .map((part) => roleLabel(part.trim(), locale)).join(' / ')
export const businessDateStatusLabel = (value: string, locale: Locale) => label(businessDateKeys, value, locale)
export const financeSourceLabel = (value: string, locale: Locale) => label(financeSourceKeys, value, locale)
export const financeDirectionLabel = (value: string, locale: Locale) => label(financeDirectionKeys, value, locale)
export const financeStatusLabel = (value: string, locale: Locale) => value.split('/')
  .map((part) => label(financeStatusKeys, part, locale)).join(' / ')
export const fundingSourceLabel = (value: string, locale: Locale) => value.split(/[,/]/)
  .map((part) => label(fundingKeys, part.trim(), locale)).join(' / ')
export const settlementKindLabel = (value: string, locale: Locale) => label(settlementKeys, value, locale)
export const folioStatusLabel = (value: number, locale: Locale) => label(folioStatusKeys, String(value), locale)
export const paymentStatusLabel = (value: string, locale: Locale) => label(paymentStatusKeys, value, locale)
export const arEntryLabel = (value: string, locale: Locale) => label(arEntryKeys, value, locale)
export const arAccountLabel = (value: string, locale: Locale) => label(arAccountKeys, value, locale)
export const arAccountStatusLabel = (value: string, locale: Locale) => label(arAccountStatusKeys, value, locale)
export const folioItemLabel = (value: string, locale: Locale) => label(folioItemKeys, value, locale)
export const cashierStatusLabel = (value: string, locale: Locale) => label(cashierStatusKeys, value, locale)
export const cashMovementLabel = (value: string, locale: Locale) => label(cashMovementKeys, value, locale)
export const reservationSourceLabel = (value: string, locale: Locale) => label(reservationSourceKeys, value, locale)
export const financialStatusLabel = (value: number, locale: Locale) => label(financialStatusKeys, String(value), locale)
export const expenseCategoryLabel = (value: string, locale: Locale) => label(expenseCategoryKeys, value, locale)
export const expenseReversalLabel = (value: number, locale: Locale) => label(expenseReversalKeys, String(value), locale)
export const attendanceCorrectionLabel = (value: string, locale: Locale) => label(attendanceCorrectionKeys, value, locale)
export const payTypeLabel = (value: string, locale: Locale) => label(payTypeKeys, value, locale)
export const payrollAdjustmentLabel = (value: string, locale: Locale) => label(payrollAdjustmentKeys, value, locale)
export const payrollDirectionLabel = (value: string, locale: Locale) => label(payrollDirectionKeys, value, locale)
export const payrollEventLabel = (value: string, locale: Locale) => label(payrollEventKeys, value, locale)

export function taskTypeLabel(type: number, locale: Locale): string {
  const key = taskTypeKeys[type]
  if (key) return i18next.t(key, { ns: 'features.task_inbox.task_copy', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped task type: ${type}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value: type })
}

export function gatewayStatusText(locale: Locale, status: string): string {
  const key = gatewayStatusKeys[status]
  if (key) return i18next.t(key, { ns: 'features.finance.finance_detail_copy', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped gateway status: ${status}`)
  return i18next.t('enum.unknown', { ns: 'common', lng: locale, value: status })
}
