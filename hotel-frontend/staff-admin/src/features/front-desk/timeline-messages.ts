import { useCallback } from 'react'
import { useLocale } from '../../i18n/useLocale'

const copy = {
  title: ['房间时间轴', 'Room timeline'],
  intro: ['查看已分房预订、实际入住和当前维修阻断。此页面仅供查看。', 'View assigned bookings, occupied rooms, and current maintenance blockers. This page is read-only.'],
  back: ['返回 Room Board', 'Back to Room Board'],
  refresh: ['刷新', 'Refresh'],
  businessDate: ['营业日', 'Business date'],
  hotelDate: ['酒店日期', 'Hotel date'],
  timeStatus: ['酒店时间状态', 'Hotel time status'],
  start: ['起始日期', 'Start date'],
  days: ['展示天数', 'Days shown'],
  day: ['天', 'days'],
  roomNumber: ['房号', 'Room number'],
  searchRoom: ['搜索房号', 'Search room number'],
  roomType: ['房型', 'Room type'],
  allTypes: ['全部房型', 'All room types'],
  apply: ['应用筛选', 'Apply filters'],
  explanation: ['空白仅表示本时间轴没有分房或入住记录，并不代表房间可以出售。“当前停用 / 维修”与开放工单的结束时间未知，不能当作未来维修排期。', 'An empty cell means no assignment or stay is recorded here; it does not prove that the room is sellable. The end times of current maintenance and open work orders are unknown, so they are not future maintenance schedules.'],
  loading: ['正在读取时间轴…', 'Loading timeline…'],
  noAccess: ['当前账号没有房间时间轴读取权限。', 'You do not have permission to view the room timeline.'],
  loadFailed: ['房间时间轴读取失败', 'Could not load the room timeline'],
  shown: ['显示', 'Showing'],
  rooms: ['间房', 'rooms'],
  unassigned: ['个已确认但未分房的预订', 'confirmed bookings without room assignments'],
  seeReservations: ['请在预订管理查看', 'View reservations'],
  previous: ['上一页房间', 'Previous rooms'],
  next: ['下一页房间', 'Next rooms'],
  page: ['第', 'Page'],
  perPage: ['每页', 'per page'],
  legend: ['时间轴图例', 'Timeline legend'],
  stay: ['实际入住', 'Occupied stay'],
  booking: ['已确认预订', 'Confirmed booking'],
  workOrder: ['当前阻断工单', 'Blocking work order'],
  unavailable: ['当前停用 / 维修', 'Currently disabled / maintenance'],
  noRooms: ['当前筛选范围没有房间。可更换房号、房型或页码。', 'No rooms match these filters. Try another room number, room type, or page.'],
  room: ['房间', 'Room'],
  floor: ['层', 'floor'],
  current: ['当前', 'Current'],
  noRecord: ['无记录', 'No record'],
} as const

export function useTimelineText() {
  const { locale } = useLocale()
  return useCallback((key: keyof typeof copy) => copy[key][locale === 'en' ? 1 : 0], [locale])
}
