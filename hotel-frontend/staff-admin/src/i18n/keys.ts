import common from './resources/zh-CN/common.json'
import reservationDetail from './resources/zh-CN/features.reservation.detail_messages.json'
import workOrderList from './resources/zh-CN/features.work_order.list_messages.json'

export type MessageKey = keyof typeof common
type PairName<T> = T extends `pair.${infer Name}` ? Name : never
export type ReservationDetailMessageKey = PairName<keyof typeof reservationDetail>
export type WorkOrderListKey = keyof typeof workOrderList
