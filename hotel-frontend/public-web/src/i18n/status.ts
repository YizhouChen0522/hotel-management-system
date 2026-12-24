const knownStates = new Set(['UNKNOWN', 'CREATED', 'PENDING', 'PROCESSING', 'REQUIRES_ACTION', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'OPEN', 'ACTIVE', 'FROZEN', 'CLOSED', 'SUCCESS', 'REJECTED', 'CREDIT', 'DEBIT', 'REFUND', 'TOP_UP', 'CASH', 'CARD', 'WALLET']);

export function paymentState(value: string, translate: (key: string) => string) {
  if (knownStates.has(value)) return translate(`status.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped payment state: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
}

const knownFolioItems = new Set([
  'ROOM_CHARGE',
  'SERVICE_CHARGE',
  'DAMAGE_CHARGE',
  'ADJUSTMENT',
  'FOLIO_TRANSFER',
]);

export function folioItemLabel(value: string, translate: (key: string) => string) {
  if (knownFolioItems.has(value)) return translate(`folioItem.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped folio item: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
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
