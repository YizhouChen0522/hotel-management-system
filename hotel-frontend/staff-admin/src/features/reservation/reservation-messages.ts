import { useCallback } from 'react'
import { useLocale } from '../../i18n/useLocale'

const copy = {
  heading: ['预订管理', 'Reservations'],
  intro: ['查看申请、确认库存并分配具体房间。价格和退款始终以后端为准。', 'Review requests, confirm capacity, and assign rooms. Prices and refunds are determined by the server.'],
  status: ['状态', 'Status'],
  allStatuses: ['全部状态', 'All statuses'],
  arrivalFrom: ['到店日期从', 'Arrival from'],
  arrivalTo: ['到店日期至', 'Arrival to'],
  search: ['查询', 'Search'],
  reset: ['重置', 'Reset'],
  datePair: ['到店日期筛选需要同时填写开始和结束日期', 'Enter both start and end arrival dates.'],
  loadFailed: ['预订列表加载失败', 'Could not load reservations'],
  booking: ['预订', 'Booking'],
  booker: ['订房人', 'Booker'],
  roomDates: ['房型 / 日期', 'Room type / dates'],
  guests: ['人数', 'Guests'],
  source: ['来源', 'Source'],
  amount: ['金额', 'Amount'],
  room: ['房间', 'Room'],
  unassigned: ['尚未分房', 'No room assigned'],
  noName: ['未登记姓名', 'Name not recorded'],
  action: ['查看与处理', 'View and manage'],
  previous: ['上一页', 'Previous'],
  next: ['下一页', 'Next'],
  page: ['第', 'Page'],
  total: ['共', 'Total'],
  records: ['条', 'records'],
} as const

export function useReservationText() {
  const { locale } = useLocale()
  return useCallback((key: keyof typeof copy) => copy[key][locale === 'en' ? 1 : 0], [locale])
}
