import type { Locale } from './locale';

const messages: Record<string, [string, string]> = {
  BOOKING_CANCELLATION_STATE: ['只有待确认或已确认的预订可以取消。', 'Only pending or approved bookings can be cancelled.'],
  BOOKING_ALREADY_CHECKED_IN: ['该预订已办理入住，请查看住宿账单或联系酒店。', 'This booking has been checked in. View your folio or contact the hotel.'],
  BOOKING_CANCELLATION_POLICY_REQUIRED: ['这笔预订的订金需要酒店确认取消政策，请联系酒店。', 'The hotel must confirm the deposit cancellation policy. Contact the hotel.'],
  CHECKIN_GUEST_REGISTRATION: ['请先完成住客登记。', 'Complete guest registration first.'],
  REFUND_CANCELLATION_REQUIRED: ['请先完成正式的预订取消，再申请退款。', 'Cancel the booking before requesting a refund.'],
  REFUND_OBLIGATION_MISSING: ['未找到对应的退款义务。', 'The refund obligation was not found.'],
  DEPOSIT_SOURCE_UNVERIFIED: ['酒店暂时无法核实原订金来源，请联系酒店处理。', 'The hotel cannot verify the original deposit source. Contact the hotel.'],
};

export function businessErrorText(code: string | null | undefined, locale: Locale): string | null {
  const translation = code ? messages[code] : undefined;
  return translation ? translation[locale === 'en' ? 1 : 0] : null;
}
