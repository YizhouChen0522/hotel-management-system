import { useCallback } from 'react'
import { useLocale } from '../../i18n/useLocale'

const copy = {
  noTurnover: ['无当前周转任务', 'No active turnover task'],
  unclaimed: ['待认领', 'Unclaimed'],
  cleaning: ['清洁中', 'Cleaning in progress'],
  done: ['清洁及检查完成', 'Cleaning and inspection complete'],
  inspection: ['等待检查', 'Awaiting inspection'],
  cancelled: ['任务已取消', 'Task cancelled'],
  unknownTurnover: ['周转状态待核对', 'Review turnover status'],
  floor: ['层', 'floor'],
  inHouse: ['在住', 'In house'],
  guestUnknown: ['住客待核对', 'Guest to be verified'],
  checkout: ['有效离店', 'Planned departure'],
  unknown: ['待核对', 'To be verified'],
  nextArrival: ['下次到店', 'Next arrival'],
  latestTurnover: ['最近周转', 'Latest turnover'],
  blockingOrders: ['个放房阻断工单', 'blocking work orders'],
  viewTasks: ['查看房务任务', 'View housekeeping tasks'],
  viewStay: ['查看 Stay', 'View stay'],
  viewBooking: ['查看 Booking', 'View booking'],
  viewReservation: ['查看预订', 'View reservation'],
  viewBlockers: ['查看阻断工单', 'View blocking work orders'],
  openBlocker: ['打开最新阻断工单', 'Open latest blocking work order'],
  viewHousekeeping: ['查看客房清洁', 'View housekeeping'],
  intro: ['房态来自酒店后端；状态变更仍通过正式业务流程。', 'Room status comes from the hotel server. Changes follow the existing workflows.'],
  timeline: ['查看房间时间轴', 'View room timeline'],
  refresh: ['刷新', 'Refresh'],
  loading: ['正在读取房态…', 'Loading room status…'],
  refreshing: ['正在刷新，当前显示上次读取的房态…', 'Refreshing. The previous room status is still shown.'],
  noAccess: ['当前账号没有 Room Board 读取权限。', 'You do not have permission to view the Room Board.'],
  loadFailed: ['房态读取失败', 'Could not load room status'],
  businessDate: ['营业日', 'Business date'],
  hotelDate: ['酒店日期', 'Hotel date'],
  rooms: ['间', 'rooms'],
  timeWarning: ['酒店时间状态需要处理', 'Hotel time status needs attention'],
  filters: ['房态筛选', 'Room status filters'],
  all: ['全部', 'All'],
  roomSearch: ['房号搜索', 'Room number search'],
  roomPlaceholder: ['输入房号', 'Enter a room number'],
  roomType: ['房型', 'Room type'],
  allTypes: ['全部房型', 'All room types'],
  floors: ['楼层', 'Floor'],
  allFloors: ['全部楼层', 'All floors'],
  showing: ['显示', 'Showing'],
  showAll: ['显示全部房间', 'Show all rooms'],
  empty: ['没有符合筛选条件的房间。', 'No rooms match these filters.'],
} as const

export function useRoomBoardText() {
  const { locale } = useLocale()
  return useCallback((key: keyof typeof copy) => copy[key][locale === 'en' ? 1 : 0], [locale])
}
