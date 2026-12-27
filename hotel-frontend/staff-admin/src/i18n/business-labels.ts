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
  DEPOSIT_SETTLEMENT_PROVIDER: 'financeSource.depositSettlementProvider',
  DEPOSIT_SETTLEMENT_WALLET: 'financeSource.depositSettlementWallet',
  DEPOSIT_SETTLEMENT_CASH: 'financeSource.depositSettlementCash',
  FOLIO_REFUND: 'financeSource.folioRefund',
  AR_PAYMENT: 'financeSource.arPayment',
  EXPENSE: 'financeSource.expense',
  EXPENSE_PAYMENT: 'financeSource.expensePayment',
  EXPENSE_REVERSAL: 'financeSource.expenseReversal',
  PAYROLL_PAYMENT: 'financeSource.payrollPayment',
  DEPOSIT_PAYMENT: 'financeSource.depositPayment',
  DEPOSIT_REFUND: 'financeSource.depositRefund',
  FOLIO_PAYMENT: 'financeSource.folioPayment',
  FOLIO_TRANSFER: 'financeSource.folioTransfer',
  PROCESSOR_PAYOUT: 'financeSource.processorPayout',
  FINANCE_REPLENISHMENT: 'financeSource.financeReplenishment',
  FINANCE_WITHDRAWAL: 'financeSource.financeWithdrawal',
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
  EXTERNAL_IN: 'financeDirection.externalIn',
  EXTERNAL_OUT: 'financeDirection.externalOut',
  INTERNAL_TRANSFER: 'financeDirection.internalTransfer',
}

const fundingKeys: Record<string, string> = {
  WALLET: 'funding.wallet',
  HOTEL_WALLET: 'funding.hotelWallet',
  CASH: 'funding.cash',
  CARD: 'funding.card',
  BANK_TRANSFER: 'funding.bankTransfer',
  DEPOSIT_TRANSFER: 'funding.depositTransfer',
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
  ROOM_RATE_ADJUSTMENT: 'folioItem.roomRateAdjustment',
  SERVICE_CHARGE: 'folioItem.serviceCharge',
  DAMAGE_CHARGE: 'folioItem.damageCharge',
  DISCOUNT: 'folioItem.discount',
  FEE_REVERSAL: 'folioItem.feeReversal',
  EARLY_CHECKOUT_REVERSAL: 'folioItem.earlyCheckoutReversal',
  LATE_CHECKOUT_FEE: 'folioItem.lateCheckoutFee',
  LATE_CHECKOUT_CONFLICT_FEE: 'folioItem.lateCheckoutConflictFee',
  STAY_FEE_REVERSAL: 'folioItem.stayFeeReversal',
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
  PAYROLL: 'expenseCategory.payroll',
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

const payrollBlockedReasonKeys: Record<string, string> = {
  NO_ACTIVE_COMPENSATION_PROFILE: 'payrollBlocked.noActiveCompensation',
  COMPENSATION_CURRENCY_MISMATCH: 'payrollBlocked.currencyMismatch',
  LEAVE_CROSSES_PAYROLL_PERIOD: 'payrollBlocked.leaveCrossesPeriod',
  UNCLOSED_ATTENDANCE_SESSION: 'payrollBlocked.unclosedAttendanceSession',
  MISSING_MONTHLY_UNPAID_LEAVE_POLICY: 'payrollBlocked.missingMonthlyUnpaidPolicy',
  MISSING_HOURLY_PAID_LEAVE_POLICY: 'payrollBlocked.missingHourlyPaidPolicy',
}

export function payrollBlockedReasonLabel(reason: string, locale: Locale): string {
  const key = payrollBlockedReasonKeys[reason]
  if (key) return i18next.t(key, { ns: 'common', lng: locale })
  if (import.meta.env.DEV) console.warn(`Unmapped payroll blocked reason: ${reason}`)
  return reason
}

const checkoutAttentionKeys: Record<string, string> = {
  OVERDUE_UNCONFIRMED_OCCUPANCY: 'checkoutAttention.overdueUnconfirmedOccupancy',
  FOLIO_MISSING: 'checkoutAttention.folioMissing',
  PENDING_REFUND: 'checkoutAttention.pendingRefund',
  FOLIO_BALANCE_UNSETTLED: 'checkoutAttention.folioBalanceUnsettled',
  DEPARTURE_DATE_MISMATCH: 'checkoutAttention.departureDateMismatch',
  READY_FOR_CHECKOUT_VALIDATION: 'checkoutAttention.readyForCheckoutValidation',
}

export function checkoutAttentionLabel(
  code: string | null | undefined,
  fallback: string,
  locale: Locale,
): string {
  if (code) {
    const key = checkoutAttentionKeys[code]
    if (key) return i18next.t(key, { ns: 'common', lng: locale })
    if (import.meta.env.DEV) console.warn(`Unmapped checkout attention code: ${code}`)
  }
  return fallback
}

const timeContextReasonKeys: Record<string, string> = {
  BUSINESS_DATE_AHEAD_OF_HOTEL_DATE: 'timeReason.aheadOfHotelDate',
  NIGHT_AUDIT_BLOCKED: 'timeReason.nightAuditBlocked',
  NIGHT_AUDIT_BLOCKED_DETAIL: 'timeReason.nightAuditBlockedDetail',
  NIGHT_AUDIT_RUNNING: 'timeReason.nightAuditRunning',
  NIGHT_AUDIT_FAILED: 'timeReason.nightAuditFailed',
  BUSINESS_DATE_STALE: 'timeReason.businessDateStale',
  NIGHT_AUDIT_PENDING: 'timeReason.nightAuditPending',
}

export function timeContextReasonLabel(
  code: string | null | undefined,
  params: Record<string, unknown> | null | undefined,
  fallback: string | null | undefined,
  locale: Locale,
): string {
  if (code) {
    const key = timeContextReasonKeys[code]
    if (key) return i18next.t(key, { ns: 'common', lng: locale, ...(params || {}) })
    if (import.meta.env.DEV) console.warn(`Unmapped time context reason code: ${code}`)
  }
  return fallback || ''
}

const settlementReasonKeys: Record<string, string> = {
  SOURCE_EVENT_MISSING: 'settlementReason.sourceEventMissing',
  PROVIDER_REFERENCE_MISMATCH: 'settlementReason.providerReferenceMismatch',
  PROVIDER_MISMATCH: 'settlementReason.providerMismatch',
  CURRENCY_MISMATCH: 'settlementReason.currencyMismatch',
  GROSS_AMOUNT_MISMATCH: 'settlementReason.grossAmountMismatch',
  DIRECTION_MISMATCH: 'settlementReason.directionMismatch',
  ITEM_NET_AMOUNT_MISMATCH: 'settlementReason.itemNetAmountMismatch',
  BATCH_TOTALS_MISMATCH: 'settlementReason.batchTotalsMismatch',
}

export function settlementReasonLabel(
  code: string | null | undefined,
  fallback: string | null | undefined,
  locale: Locale,
): string {
  if (code) {
    const key = settlementReasonKeys[code]
    if (key) return i18next.t(key, { ns: 'common', lng: locale })
    if (import.meta.env.DEV) console.warn(`Unmapped settlement reason code: ${code}`)
  }
  return fallback || ''
}

const financeExceptionReasonKeys: Record<string, string> = {
  CASH_HANDOVER_DISCREPANCY: 'financeException.cashHandoverDiscrepancy',
  PAYMENT_MANUAL_REVIEW: 'financeException.paymentManualReview',
  PAYMENT_FULFILLMENT_INCOMPLETE: 'financeException.paymentFulfillmentIncomplete',
  NIGHT_AUDIT_BLOCKED: 'financeException.nightAuditBlocked',
  NIGHT_AUDIT_FAILED: 'financeException.nightAuditFailed',
  GATEWAY_SETTLEMENT_UNRESOLVED: 'financeException.gatewayUnresolved',
  GATEWAY_SETTLEMENT_SOURCE_EVENT_MISSING: 'financeException.gatewaySourceEventMissing',
  GATEWAY_SETTLEMENT_PROVIDER_REFERENCE_MISMATCH: 'financeException.gatewayProviderReferenceMismatch',
  GATEWAY_SETTLEMENT_PROVIDER_MISMATCH: 'financeException.gatewayProviderMismatch',
  GATEWAY_SETTLEMENT_CURRENCY_MISMATCH: 'financeException.gatewayCurrencyMismatch',
  GATEWAY_SETTLEMENT_GROSS_AMOUNT_MISMATCH: 'financeException.gatewayGrossAmountMismatch',
  GATEWAY_SETTLEMENT_DIRECTION_MISMATCH: 'financeException.gatewayDirectionMismatch',
  GATEWAY_SETTLEMENT_ITEM_NET_AMOUNT_MISMATCH: 'financeException.gatewayItemNetAmountMismatch',
  GATEWAY_SETTLEMENT_BATCH_TOTALS_MISMATCH: 'financeException.gatewayBatchTotalsMismatch',
}

export function financeExceptionReasonLabel(
  item: { reasonCode?: string | null; reasonParams?: Record<string, unknown> | null; reason: string },
  locale: Locale,
): string {
  if (item.reasonCode) {
    const key = financeExceptionReasonKeys[item.reasonCode]
    if (key) {
      const params: Record<string, unknown> = { ...(item.reasonParams || {}) }
      if (typeof params.differenceType === 'string') {
        const diffKey = `cashDiff.${params.differenceType}`
        if (i18next.exists(diffKey, { ns: 'common', lng: locale })) {
          params.differenceType = i18next.t(diffKey, { ns: 'common', lng: locale })
        }
      }
      return i18next.t(key, { ns: 'common', lng: locale, ...params })
    }
    if (import.meta.env.DEV) console.warn(`Unmapped finance exception reason code: ${item.reasonCode}`)
  }
  return item.reason
}

const taskRecordDetailKeys: Record<string, string> = {
  TASK_CREATED_GENERAL: 'taskDetail.createdGeneral',
  TASK_CREATED_TURNOVER: 'taskDetail.createdTurnover',
  TASK_CREATED_MAINTENANCE: 'taskDetail.createdMaintenance',
  TASK_CREATED_CLEANING: 'taskDetail.createdCleaning',
  TASK_CREATED_GUEST_SERVICE: 'taskDetail.createdGuestService',
  TASK_CREATED_REPAIR: 'taskDetail.createdRepair',
  TASK_ASSIGNED_DEPARTMENT_SNAPSHOT: 'taskDetail.assignedDepartmentSnapshot',
  SUBTASK_CREATED_CHILD: 'taskDetail.subtaskCreatedChild',
  CLEANING_REQUESTED_ROOM: 'taskDetail.cleaningRequestedRoom',
  TASK_COMPLETED_ALL_BRANCHES: 'taskDetail.completedAllBranches',
  TASK_COMPLETED_CASH_HANDOVER: 'taskDetail.completedCashHandover',
  TODO_CREATED_REF: 'taskDetail.todoCreatedRef',
}

export function taskRecordDetailLabel(
  code: string | null | undefined,
  params: Record<string, unknown> | null | undefined,
  fallback: string | null | undefined,
  locale: Locale,
): string {
  if (code) {
    const key = taskRecordDetailKeys[code]
    if (key) return i18next.t(key, { ns: 'common', lng: locale, ...(params || {}) })
    if (import.meta.env.DEV) console.warn(`Unmapped task record detail code: ${code}`)
  }
  return fallback || ''
}

export function timelineEventLabel(
  event: { type: string; label: string; bookingId: number | null; stayId: number | null; workOrderId: number | null },
  roomStatus: number,
  locale: Locale,
): string {
  if (event.type === 'BOOKING' && event.bookingId != null) {
    return i18next.t('timelineEvent.booking', { ns: 'common', lng: locale, id: event.bookingId })
  }
  if (event.type === 'STAY' && event.stayId != null) {
    return i18next.t('timelineEvent.stay', { ns: 'common', lng: locale, id: event.stayId })
  }
  if (event.type === 'WORK_ORDER' && event.workOrderId != null) {
    return i18next.t('timelineEvent.workOrder', { ns: 'common', lng: locale, id: event.workOrderId })
  }
  if (event.type === 'UNAVAILABLE') {
    const key = roomStatus === 0 ? 'timelineEvent.disabledUnknownEnd' : 'timelineEvent.maintenanceUnknownEnd'
    return i18next.t(key, { ns: 'common', lng: locale })
  }
  return event.label
}

export function folioItemDescriptionLabel(
  itemType: string,
  description: string | null | undefined,
  locale: Locale,
): string {
  const text = (description || '').trim()
  if (!text) return folioItemLabel(itemType, locale)

  if (itemType === 'ROOM_CHARGE') {
    const base = text.match(/^(?:Room charge|ROOM_CHARGE) for (\d{4}-\d{2}-\d{2})$/)
    if (base) return i18next.t('folioDesc.roomCharge', { ns: 'common', lng: locale, date: base[1] })
    const afterRoom = text.match(/^Room charge for (\d{4}-\d{2}-\d{2}) after room change$/)
    if (afterRoom) return i18next.t('folioDesc.roomChargeAfterRoomChange', { ns: 'common', lng: locale, date: afterRoom[1] })
    const afterType = text.match(/^Room charge for (\d{4}-\d{2}-\d{2}) after room type change$/)
    if (afterType) return i18next.t('folioDesc.roomChargeAfterRoomTypeChange', { ns: 'common', lng: locale, date: afterType[1] })
  } else if (itemType === 'ROOM_RATE_ADJUSTMENT') {
    const rev = text.match(/^Reversal of room charge for (\d{4}-\d{2}-\d{2}) due to room change$/)
    if (rev) return i18next.t('folioDesc.roomChangeReversal', { ns: 'common', lng: locale, date: rev[1] })
  } else if (itemType === 'EARLY_CHECKOUT_REVERSAL') {
    const rev = text.match(/^EARLY_CHECKOUT_REVERSAL of item (\d+)$/)
    if (rev) return i18next.t('folioDesc.earlyCheckoutReversal', { ns: 'common', lng: locale, id: rev[1] })
  } else if (itemType === 'STAY_FEE_REVERSAL') {
    const rev = text.match(/^STAY_FEE_REVERSAL of item (\d+)$/)
    if (rev) return i18next.t('folioDesc.stayFeeReversal', { ns: 'common', lng: locale, id: rev[1] })
  } else if (itemType === 'LATE_CHECKOUT_FEE') {
    const late = text.match(/^LATE_CHECKOUT_FEE for (\d{4}-\d{2}-\d{2})$/)
    if (late) return i18next.t('folioDesc.lateCheckoutFee', { ns: 'common', lng: locale, date: late[1] })
  } else if (itemType === 'LATE_CHECKOUT_CONFLICT_FEE') {
    const late = text.match(/^LATE_CHECKOUT_CONFLICT_FEE for (\d{4}-\d{2}-\d{2})$/)
    if (late) return i18next.t('folioDesc.lateCheckoutConflictFee', { ns: 'common', lng: locale, date: late[1] })
  }

  return text
}
