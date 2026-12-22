import type { Locale } from './locale'

const messages: Record<string, [string, string]> = {
  BOOKING_CANCELLATION_STATE: ['只有待确认或已确认的预订可以取消。', 'Only pending or approved bookings can be cancelled.'],
  BOOKING_ALREADY_CHECKED_IN: ['该预订已办理入住，请前往住宿详情处理。', 'This booking has been checked in. Continue from the stay details.'],
  BOOKING_CANCELLATION_POLICY_REQUIRED: ['这笔历史预订有订金，须先确认适用的取消政策。', 'This legacy booking has a deposit. Confirm its cancellation policy first.'],
  BOOKING_PENDING_DEPOSIT_REFUND: ['请先处理已有的订金退款申请。', 'Resolve the existing deposit refund request first.'],
  DEPOSIT_SOURCE_UNVERIFIED: ['无法确认原订金来源对应的合法退款渠道。', 'The original deposit cannot be linked to a supported refund channel.'],
  DEPOSIT_WALLET_PAYMENT_UNVERIFIED: ['无法核实原钱包订金付款记录。', 'The original wallet deposit payment could not be verified.'],
  DEPOSIT_PROVIDER_PAYMENT_UNVERIFIED: ['无法核实原支付服务商的可信付款记录。', 'The original trusted provider payment could not be verified.'],
  CHECKIN_BOOKING_NOT_APPROVED: ['请先确认预订，再办理入住。', 'Approve the booking before check-in.'],
  CHECKIN_ROOM_NOT_ASSIGNED: ['请先为预订分配房间。', 'Assign a room before check-in.'],
  CHECKIN_ARRIVAL_DATE: ['仅可在合同约定的入住日期办理入住。', 'Check-in is allowed only on the contracted arrival date.'],
  CHECKIN_GUEST_REGISTRATION: ['请先完成并确认住客登记。', 'Complete and confirm guest registration first.'],
  CHECKIN_ROOM_STATUS: ['已分配房间当前不处于预订房态，请检查房态。', 'The assigned room is not in booked status. Review its room status.'],
  CHECKIN_ROOM_TYPE: ['已分配房间的房型与预订不符。', 'The assigned room type does not match the booking.'],
  CHECKOUT_ADJUSTMENT_REQUIRED: ['离店日期与当前住宿计划不符，请先办理提前退房或延住调整。', 'The departure date differs from the stay plan. Record an early checkout or extension first.'],
  CHECKOUT_LATE_EXTENSION_REQUIRED: ['已超过晚退截止时间，请先办理正式延住。', 'The late checkout cutoff has passed. Record an extension first.'],
  CHECKOUT_LATE_ADJUSTMENT_REQUIRED: ['请先办理晚退调整。', 'Record a late checkout adjustment first.'],
  CHECKOUT_ASSIGNMENT_MISSING: ['没有有效的住宿分房记录，无法退房。', 'The stay has no active room assignment for checkout.'],
  ROOM_RELEASE_STATUS: ['房间须先处于维修房态，才能执行放房。', 'The room must be in maintenance status before release.'],
  ROOM_RELEASE_OCCUPIED: ['房间仍被有效住宿或预订使用。', 'An active stay or reservation still uses this room.'],
  ROOM_RELEASE_WORK_ORDER: ['请先完成或取消阻断放房的维修工单。', 'Complete or cancel the blocking work order first.'],
  ROOM_RELEASE_REPAIR: ['请先完成未结维修事项。', 'Complete the open repair before release.'],
  ROOM_RELEASE_CLEANING: ['请先完成清洁和检查。', 'Complete cleaning and inspection before release.'],
  ROOM_RELEASE_INSPECTION: ['最近一次检查须通过后才能放房。', 'The latest inspection must pass before release.'],
  REFUND_EXTERNAL_PROOF_REQUIRED: ['外部参考号不能证明退款完成，请使用经核实的渠道专用流程。', 'An external reference does not prove a refund. Use the verified channel workflow.'],
  REFUND_CANCELLATION_REQUIRED: ['须先记录正式的预订取消，才能处理退款。', 'A recorded reservation cancellation is required before refund.'],
  REFUND_OBLIGATION_MISSING: ['未找到对应的退款义务。', 'The refund obligation was not found.'],
  REFUND_FINANCE_AUTHORITY: ['此退款需要财务授权。', 'Finance authorization is required for this refund.'],
  CASHIER_STATE_CHANGED: ['收银班次状态已变化，请刷新后核对。', 'The cashier shift changed. Refresh and review its state.'],
}

export function businessErrorText(code: string | null | undefined, locale: Locale): string | null {
  const translation = code ? messages[code] : undefined
  return translation ? translation[locale === 'en' ? 1 : 0] : null
}
