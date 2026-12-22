import { useCallback } from 'react'
import { useLocale } from '../../i18n/useLocale'

const copy = {
  heading: ['住宿管理', 'Stays'],
  intro: ['查看在住房、实际住客、房间分配和退房状态。', 'View occupied rooms, guests, assignments, and checkout status.'],
  status: ['Stay 状态', 'Stay status'],
  all: ['全部', 'All'],
  inHouse: ['在住', 'In house'],
  checkedOut: ['已退房', 'Checked out'],
  stay: ['住宿', 'Stay'],
  guestBooker: ['住客 / 订房人', 'Guest / booker'],
  room: ['房间', 'Room'],
  planned: ['计划日期', 'Planned dates'],
  actual: ['实际时间', 'Actual times'],
  detailGuest: ['实际住客见详情', 'See guest details'],
  roomUnavailable: ['房间资料不可用', 'Room details unavailable'],
  to: ['至', 'to'],
  departure: ['离店', 'Departed'],
  notCheckedOut: ['尚未退房', 'Not checked out'],
  view: ['查看住宿', 'View stay'],
  previous: ['上一页', 'Previous'],
  next: ['下一页', 'Next'],
  page: ['第', 'Page'],
  total: ['共', 'Total'],
  records: ['条', 'records'],
  loadFailed: ['住宿列表加载失败', 'Could not load stays'],
} as const

export function useStayListText() {
  const { locale } = useLocale()
  return useCallback((key: keyof typeof copy) => copy[key][locale === 'en' ? 1 : 0], [locale])
}
