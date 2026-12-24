import { apiFetch } from '../../lib/api/client'
import type { Page } from './finance-api'

export const expenseStatus: Record<number, string> = {
  0: 'copy.draft',
  1: 'copy.pending.approval',
  2: 'copy.approved',
  3: 'copy.paid',
  4: 'copy.rejected',
  5: 'copy.cancelled',
}

export type ArAccountRow = {
  id: number
  accountType: string
  name: string
  status: string
  currency: string
  creditLimit: number | null
  paymentTermsDays: number | null
  outstanding: number
  createTime: string
}

export type ArAccountView = {
  account: ArAccountRow & {
    contactName: string | null
    contactEmail: string | null
    externalReference: string | null
  }
  outstanding: number
  availableCredit: number | null
}

export type ArEntry = {
  id: number
  accountId: number
  folioId: number | null
  entryType: string
  amount: number
  currency: string
  postingBusinessDate: string
  occurredAt: string
  paymentMethod: string | null
  externalReference: string | null
  reason: string | null
}

export type Expense = {
  id: number
  amount: number
  currency: string
  category: string
  description: string
  expenseDate: string
  serviceDate: string | null
  postingBusinessDate: string | null
  status: number
  createdBy: number
  approvedBy: number | null
  rejectedBy: number | null
  paidBy: number | null
  approvedAt: string | null
  rejectedAt: string | null
  paidAt: string | null
  rejectionReason: string | null
  paymentMethod: string | null
  externalReference: string | null
  relatedType: string | null
  relatedId: number | null
  createTime: string
}

export type ExpenseDetail = {
  expense: Expense
  originalPaidAmount: number
  reversedAmount: number
  netCashExpense: number
  fullyReversed: boolean
  reversals: Array<{
    id: number
    amount: number
    status: number
    reason: string
    initiatedBy: number
  }>
}

export type ArFilters = {
  status: string
  accountType: string
  query: string
  page: number
}

export function listArAccounts(filters: ArFilters) {
  const query = new URLSearchParams({ page: String(filters.page), pageSize: '20' })
  if (filters.status) query.set('status', filters.status)
  if (filters.accountType) query.set('accountType', filters.accountType)
  if (filters.query) query.set('query', filters.query)
  return apiFetch<Page<ArAccountRow>>(`/api/finance/ar/accounts?${query}`)
}

export const getArAccount = (id: number) =>
  apiFetch<ArAccountView>(`/api/finance/ar/accounts/${id}`)

export const getArStatement = (id: number, page: number) =>
  apiFetch<Page<ArEntry>>(`/api/finance/ar/accounts/${id}/statement?page=${page}&pageSize=20`)

export const createArAccount = (request: {
  accountType: string
  name: string
  currency: string
  creditLimit: number | null
  paymentTermsDays: number | null
}) => apiFetch<ArAccountView>('/api/finance/ar/accounts', {
  method: 'POST',
  body: JSON.stringify(request),
})

export const transferFolioToAr = (
  accountId: number,
  folioId: number,
  amount: number,
  reason: string,
  requestKey: string,
) => apiFetch<ArEntry>(`/api/finance/ar/accounts/${accountId}/folios/${folioId}/transfer`, {
  method: 'POST',
  body: JSON.stringify({ amount, reason, requestKey }),
})

export const collectArCash = (
  accountId: number,
  amount: number,
  requestKey: string,
) => apiFetch<ArEntry>(`/api/finance/ar/accounts/${accountId}/payments`, {
  method: 'POST',
  body: JSON.stringify({ amount, requestKey, paymentMethod: 'CASH' }),
})

export type ExpenseFilters = {
  status: string
  category: string
  from: string
  to: string
  page: number
}

export function listExpenses(filters: ExpenseFilters) {
  const query = new URLSearchParams({ page: String(filters.page), pageSize: '20' })
  if (filters.status) query.set('status', filters.status)
  if (filters.category) query.set('category', filters.category)
  if (filters.from) query.set('from', filters.from)
  if (filters.to) query.set('to', filters.to)
  return apiFetch<Page<Expense>>(`/api/finance/expenses?${query}`)
}

export const getExpense = (id: number) =>
  apiFetch<ExpenseDetail>(`/api/finance/expenses/${id}`)

export const createExpense = (request: {
  amount: number
  currency: string
  category: string
  description: string
  expenseDate: string
  requestKey: string
}) => apiFetch<Expense>('/api/finance/expenses', {
  method: 'POST',
  body: JSON.stringify(request),
})

export const processExpense = (
  id: number,
  action: 'submit' | 'approve' | 'reject' | 'cancel',
  reason: string,
  requestKey: string,
) => apiFetch<Expense>(`/api/finance/expenses/${id}/${action}`, {
  method: 'POST',
  body: JSON.stringify({ reason, requestKey }),
})

export const payExpenseCash = (id: number, requestKey: string) =>
  apiFetch<Expense>(`/api/finance/expenses/${id}/pay`, {
    method: 'POST',
    body: JSON.stringify({ requestKey, paymentMethod: 'CASH' }),
  })
