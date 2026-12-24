import type { Locale } from "@/i18n/locale";

export const money = (amount: number, currency = "CNY", locale: Locale = "zh-CN") =>
  new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);

export const dateText = (value: string, locale: Locale = "zh-CN") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));

const knownBookingStatuses = new Set([0, 1, 4, 5, 6]);

export const statusText = (value: number, translate: (key: string) => string) => {
  if (knownBookingStatuses.has(value)) return translate(`bookingStatus.${value}`);
  if (process.env.NODE_ENV !== 'production') console.warn(`Unmapped booking status: ${value}`);
  return `${translate('status.UNKNOWN')} (${value})`;
};
