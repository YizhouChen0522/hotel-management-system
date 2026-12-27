import { apiFetch } from '../../lib/api/client'

export type Page<T> = { items: T[]; page: number; pageSize: number; total: number; hasNext: boolean }
export type Movement = {
  id: number; direction: string; amount: number; currency: string; sourceType: string
  sourceId: number; businessDate: string; occurredAt: string
}
export type Overview = {
  businessDate: string; businessDateStatus: string; pendingWalletRefunds: number
  pendingDepositRefunds: number; pendingDepositSettlements: number
  outstandingFolios: number; outstandingFolioBalances: { currency: string; dueAmount: number; creditAmount: number }[]
  activeCashierShifts: number; financeExceptions: number; recentMovements: Movement[]
}
export type RefundRow = {
  id: number; type: 'FOLIO_WALLET' | 'DEPOSIT_WALLET'; folioId: number | null
  bookingId: number; amount: number; currency: string; status: number
  destination: string; reason: string; processReason: string | null
  requestedBy: number; requesterName: string | null; processedBy: number | null
  processorName: string | null; createTime: string; processedTime: string | null
}
export type Settlement = {
  id: number; bookingId: number; kind: string; amount: number
  status: number; createTime: string
}
export type Drawer = {
  id: number; code: string; name: string; currency: string; status: string
  activeShiftId: number | null
}
export type Shift = {
  id: number; drawerId: number; operatorUserId: number; status: string
  openingCount: number; expectedClosing: number | null; closingCount: number | null
  closingVariance: number | null; openedAt: string; closedAt: string | null
  openingBusinessDate: string; closingBusinessDate: string | null
}
export type ShiftView = { shift: Shift; expected: number; variance: { id: number; status: string; differenceAmount: number } | null; handover: { id: number; status: string; differenceAmount: number } | null }
export type Handover = { id: number; status: string; differenceAmount: number; nextShiftId: number }
export type DepositBalance = {
  received: number; refunded: number; transferred: number; pendingRefund: number
  balance: number; available: number; forfeited: number; externalRefunded: number
}
export type DepositPayment = { id: number; amount: number; paymentMethod: string; receivedTime: string; businessDate: string }
export type DepositTransfer = { id: number; folioId: number; stayId: number; amount: number; businessDate: string }
export type DepositRefund = { id: number; amount: number; status: number; reason: string; createTime: string }
export type DepositSettlementRow = {
  id: number; bookingId: number; accountId: number; kind: string
  amount: number; currency: string; status: number; sourceChannels: string | null
  targetChannel: string; createdBy: number; processedBy: number | null
  externalReference: string | null; businessDate: string | null
  createTime: string; processedTime: string | null; cancellationReason: string | null
}
export type ProviderRefundProgress = {
  id: number; status: 'PENDING' | 'SUCCEEDED' | 'FAILED'
  merchantRefundNo: string; providerRefundId: string | null
  amount: number; currency: string; createdAt: string; completedAt: string | null
}
export type SettlementRefundEligibility = {
  action: 'WALLET' | 'CASH' | 'MOCK' | 'NONE'
  eligible: boolean; reason: string
}
export type BookingFinanceDetail = {
  bookingId: number; status: number; reservationSource: string
  checkInDate: string; checkOutDate: string; contractAmount: number; currency: string
  policyId: number | null; policyName: string | null; policyVersion: number | null
  depositAccountId: number | null; depositBalance: DepositBalance | null
  depositPayments: DepositPayment[]; transfers: DepositTransfer[]
  depositRefunds: DepositRefund[]; settlements: DepositSettlementRow[]
  stayId: number | null; folioId: number | null
}
export type FolioFinanceDetail = {
  folioId: number; stayId: number; bookingId: number; status: number; currency: string
  totalAmount: number; paidAmount: number; refundedAmount: number
  arTransferredAmount: number; balanceAmount: number; closedTime: string | null
  charges: Array<{ id: number; itemType: string; description: string; amount: number; businessDate: string }>
  payments: Array<{ id: number; amount: number; paymentMethod: string; status: string; businessDate: string }>
  refunds: Array<{ id: number; amount: number; status: string; destination: string; reason: string }>
  arEntries: Array<{ id: number; entryType: string; amount: number; currency: string; postingBusinessDate: string }>
  transactions: Movement[]
}
export type GatewayBatch = {
  id: number; provider: string; providerBatchId: string; currency: string
  status: string; reconciliationStatus: string; exceptionReason: string | null; exceptionReasonCode?: string | null
  declaredGross: number; calculatedGross: number; postingBusinessDate: string
}
export type GatewayDetail = {
  batch: GatewayBatch
  items: Array<{ id: number; sourceType: string; sourceId: number; status: string; exceptionReason: string | null; exceptionReasonCode?: string | null; grossAmount: number }>
  reconciliationHistory: Array<{ id: number; attemptNo: number; status: string; exceptionReason: string | null; exceptionReasonCode?: string | null; createTime: string }>
  payout: { id: number; status: string; amount: number } | null
}
export type InvoiceLine = {
  id: number; invoiceId: number; lineNumber: number; folioItemId: number
  itemType: string; description: string; businessDate: string
  quantity: number; unitPrice: number; amount: number
}
export type Invoice = {
  id: number; invoiceNumber: string; folioId: number; bookingId: number
  currency: string; recipientName: string; recipientEmail: string | null
  billingAddress: string | null; taxIdentifier: string | null
  status: number; subtotal: number; totalAmount: number
  issuedBy: number; issuedTime: string; voidedBy: number | null
  voidedTime: string | null; voidReason: string | null
}
export type InvoiceView = { invoice: Invoice; lines: InvoiceLine[] }
export type IssueInvoicePayload = {
  requestKey: string; recipientName: string; recipientEmail?: string | null
  billingAddress?: string | null; taxIdentifier?: string | null
}

export const getOverview = () => apiFetch<Overview>('/api/staff/finance/overview')
export const getFinanceBooking = (id: number) => apiFetch<BookingFinanceDetail>(`/api/staff/finance/bookings/${id}`)
export const getFinanceFolio = (id: number) => apiFetch<FolioFinanceDetail>(`/api/staff/finance/folios/${id}`)
export const listDepositSettlements = (status: string, kind: string, bookingId: string, page: number) => {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' })
  if (status) query.set('status', status)
  if (kind) query.set('kind', kind)
  if (bookingId) query.set('bookingId', bookingId)
  return apiFetch<Page<DepositSettlementRow>>(`/api/staff/finance/deposit-settlements?${query}`)
}
export const getDepositSettlement = (id: number) => apiFetch<DepositSettlementRow>(`/api/staff/finance/deposit-settlements/${id}`)
export const getProviderRefund = (id: number) => apiFetch<ProviderRefundProgress | null>(`/api/staff/finance/deposit-settlements/${id}/provider-refund`)
export const getRefundEligibility = (id: number) => apiFetch<SettlementRefundEligibility>(`/api/staff/finance/deposit-settlements/${id}/refund-eligibility`)
export const startProviderRefund = (row: DepositSettlementRow) => apiFetch<ProviderRefundProgress>(
  `/api/reservations/${row.bookingId}/deposit-settlements/${row.id}/refund-provider`,
  { method: 'POST' },
)
export const refundWalletSettlement = (row: DepositSettlementRow) => apiFetch<DepositSettlementRow>(
  `/api/reservations/${row.bookingId}/deposit-settlements/${row.id}/refund-wallet`,
  { method: 'POST' },
)
export const refundCashSettlement = (row: DepositSettlementRow) => apiFetch<DepositSettlementRow>(
  `/api/reservations/${row.bookingId}/deposit-settlements/${row.id}/refund-cash`,
  { method: 'POST' },
)
export const confirmExternalRefund = (row: DepositSettlementRow, externalReference: string) => apiFetch<DepositSettlementRow>(`/api/reservations/${row.bookingId}/deposit-settlements/${row.id}/confirm-external-refund`, {
  method: 'POST', body: JSON.stringify({ externalReference }),
})
export const listGatewayBatches = (page: number) => apiFetch<Page<GatewayBatch>>(`/api/finance/settlements?page=${page}&pageSize=20`)
export const getGatewayBatch = (id: number) => apiFetch<GatewayDetail>(`/api/finance/settlements/${id}`)
export const listFolioInvoices = (folioId: number) => apiFetch<InvoiceView[]>(`/api/folios/${folioId}/invoices`)
export const issueFolioInvoice = (folioId: number, payload: IssueInvoicePayload) => apiFetch<InvoiceView>(
  `/api/admin/billing/folios/${folioId}/invoices`,
  { method: 'POST', body: JSON.stringify(payload) },
)
export const voidFolioInvoice = (invoiceId: number, reason: string) => apiFetch<InvoiceView>(
  `/api/admin/billing/invoices/${invoiceId}/void`,
  { method: 'POST', body: JSON.stringify({ reason }) },
)
export const reconcileGatewayBatch = (id: number, requestKey: string) => apiFetch<GatewayDetail>(`/api/finance/settlements/${id}/reconcile`, {
  method: 'POST', body: JSON.stringify({ requestKey }),
})
export const getRefunds = (status: string, type: string, page: number) => {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' })
  if (status) query.set('status', status)
  if (type) query.set('type', type)
  return apiFetch<Page<RefundRow>>(`/api/staff/finance/refunds?${query}`)
}
export const getSettlements = () => apiFetch<Page<Settlement>>('/api/staff/finance/deposit-settlements/pending?page=1&pageSize=8')
export type FinanceExceptionRow = {
  sourceType: string; sourceId: number; reason: string; status: string
  reasonCode?: string | null; reasonParams?: Record<string, unknown> | null
}
export const getExceptions = () => apiFetch<Page<FinanceExceptionRow>>('/api/finance/operations/exceptions?page=1&pageSize=8')
export const processRefund = (refund: RefundRow, decision: 'confirm' | 'fail', reason: string, key: string) => {
  const base = refund.type === 'FOLIO_WALLET'
    ? `/api/folios/${refund.folioId}/refunds/${refund.id}`
    : `/api/bookings/${refund.bookingId}/deposit/refunds/${refund.id}`
  return apiFetch(`${base}/${decision}`, {
    method: 'POST', body: JSON.stringify({ requestKey: key, reason }),
  })
}
export const getDrawers = (page: number) => apiFetch<Page<Drawer>>(`/api/cashier/drawers?page=${page}&pageSize=20`)
export const getDrawer = (id: number) => apiFetch<Drawer>(`/api/cashier/drawers/${id}`)
export const getShifts = (page: number) => apiFetch<Page<Shift>>(`/api/cashier/shifts?page=${page}&pageSize=20`)
export const getMyShifts = (page: number) => apiFetch<Page<Shift>>(`/api/cashier/shifts/mine?page=${page}&pageSize=20`)
export const getShift = (id: number) => apiFetch<ShiftView>(`/api/cashier/shifts/${id}`)
export const getShiftMovements = (id: number, page: number) => apiFetch<Page<{ id: number; direction: string; amount: number; currency: string; movementType: string; occurredAt: string }>>(`/api/cashier/shifts/${id}/movements?page=${page}&pageSize=20`)
export const openShift = (drawerId: number, amount: string) => apiFetch<ShiftView>(`/api/cashier/drawers/${drawerId}/shifts`, { method: 'POST', body: JSON.stringify({ amount }) })
export const countShift = (shiftId: number, amount: string) => apiFetch<ShiftView>(`/api/cashier/shifts/${shiftId}/count`, { method: 'POST', body: JSON.stringify({ amount }) })
export const closeShift = (shiftId: number, amount: string, reason: string) => apiFetch<ShiftView>(`/api/cashier/shifts/${shiftId}/close`, { method: 'POST', body: JSON.stringify({ amount, reason }) })
export const getPendingHandover = () => apiFetch<Handover | null>('/api/cashier/handovers/pending')
export const confirmHandover = (id: number) => apiFetch<Handover>(`/api/cashier/handovers/${id}/confirm`, { method: 'POST' })
