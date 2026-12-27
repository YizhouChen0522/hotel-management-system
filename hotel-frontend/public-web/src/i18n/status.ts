const knownStates = new Set([
  'UNKNOWN',
  'CREATED',
  'PENDING',
  'PROCESSING',
  'REQUIRES_ACTION',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
  'COMPLETED',
  'OPEN',
  'ACTIVE',
  'FROZEN',
  'CLOSED',
  'SUCCESS',
  'REJECTED',
  'CREDIT',
  'DEBIT',
  'REFUND',
  'TOP_UP',
  'CASH',
  'CARD',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'ONLINE',
  'BANK_TRANSFER',
  'DEPOSIT_TRANSFER',
  'HOTEL_WALLET',
  'MOCK',
  'OTHER',
  'WALLET',
]);

export function paymentState(value: string, translate: (key: string) => string) {
  if (knownStates.has(value)) return translate(`status.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped payment state: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
}

const knownReservationSources = new Set([
  'CUSTOMER_PORTAL',
  'STAFF_DIRECT',
  'WALK_IN',
]);

export function reservationSourceLabel(value: string, translate: (key: string) => string) {
  if (knownReservationSources.has(value)) return translate(`reservationSource.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped reservation source: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
}

const knownFolioItems = new Set([
  'ROOM_CHARGE',
  'ROOM_RATE_ADJUSTMENT',
  'SERVICE_CHARGE',
  'DAMAGE_CHARGE',
  'DISCOUNT',
  'FEE_REVERSAL',
  'EARLY_CHECKOUT_REVERSAL',
  'LATE_CHECKOUT_FEE',
  'LATE_CHECKOUT_CONFLICT_FEE',
  'STAY_FEE_REVERSAL',
  'ADJUSTMENT',
  'FOLIO_TRANSFER',
]);

export function folioItemLabel(value: string, translate: (key: string) => string) {
  if (knownFolioItems.has(value)) return translate(`folioItem.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped folio item: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
}

type TranslateWithParams = (key: string, values?: Record<string, string>) => string;

export function folioItemDescriptionLabel(
  itemType: string,
  description: string | null | undefined,
  translate: TranslateWithParams,
) {
  const text = (description || '').trim();
  if (!text) return folioItemLabel(itemType, translate);

  if (itemType === 'ROOM_CHARGE') {
    const base = text.match(/^(?:Room charge|ROOM_CHARGE) for (\d{4}-\d{2}-\d{2})$/);
    if (base) return translate('folioDesc.roomCharge', { date: base[1] });
    const afterRoom = text.match(/^Room charge for (\d{4}-\d{2}-\d{2}) after room change$/);
    if (afterRoom) return translate('folioDesc.roomChargeAfterRoomChange', { date: afterRoom[1] });
    const afterType = text.match(/^Room charge for (\d{4}-\d{2}-\d{2}) after room type change$/);
    if (afterType) return translate('folioDesc.roomChargeAfterRoomTypeChange', { date: afterType[1] });
  } else if (itemType === 'ROOM_RATE_ADJUSTMENT') {
    const rev = text.match(/^Reversal of room charge for (\d{4}-\d{2}-\d{2}) due to room change$/);
    if (rev) return translate('folioDesc.roomChangeReversal', { date: rev[1] });
  } else if (itemType === 'EARLY_CHECKOUT_REVERSAL') {
    const rev = text.match(/^EARLY_CHECKOUT_REVERSAL of item (\d+)$/);
    if (rev) return translate('folioDesc.earlyCheckoutReversal', { id: rev[1] });
  } else if (itemType === 'STAY_FEE_REVERSAL') {
    const rev = text.match(/^STAY_FEE_REVERSAL of item (\d+)$/);
    if (rev) return translate('folioDesc.stayFeeReversal', { id: rev[1] });
  } else if (itemType === 'LATE_CHECKOUT_FEE') {
    const late = text.match(/^LATE_CHECKOUT_FEE for (\d{4}-\d{2}-\d{2})$/);
    if (late) return translate('folioDesc.lateCheckoutFee', { date: late[1] });
  } else if (itemType === 'LATE_CHECKOUT_CONFLICT_FEE') {
    const late = text.match(/^LATE_CHECKOUT_CONFLICT_FEE for (\d{4}-\d{2}-\d{2})$/);
    if (late) return translate('folioDesc.lateCheckoutConflictFee', { date: late[1] });
  }

  return text;
}

const knownWalletSources = new Set([
  'DEPOSIT_REFUND',
  'REFUND',
  'PAYMENT',
  'DEPOSIT_PAYMENT',
  'TOP_UP_REQUEST',
]);

export function walletSourceLabel(value: string, translate: (key: string) => string) {
  if (knownWalletSources.has(value)) return translate(`walletSource.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped wallet source: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
}
