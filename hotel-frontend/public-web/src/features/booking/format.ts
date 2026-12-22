import type { Locale } from "@/i18n/locale";

export const bookingStatus: Record<number, string> = {
  0: "待酒店确认",
  1: "已确认",
  4: "已取消",
  5: "酒店已拒绝",
  6: "未到店",
};

export const money = (amount: number, currency = "CNY", locale: Locale = "zh-CN") =>
  new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);

export const dateText = (value: string, locale: Locale = "zh-CN") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));

export const statusText = (value: number, locale: Locale) => {
  const labels = locale === "en"
    ? { 0: "Pending hotel approval", 1: "Confirmed", 4: "Cancelled", 5: "Rejected by hotel", 6: "No-show" }
    : bookingStatus;
  return labels[value as keyof typeof labels] || (locale === "en" ? `Status ${value}` : `状态 ${value}`);
};
