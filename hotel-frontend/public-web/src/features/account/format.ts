import type { Locale } from "@/i18n/locale";

export function currency(amount: number, code = "CNY", locale: Locale = "zh-CN") {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
  }).format(amount);
}

export function dateTime(value: string | null, locale: Locale = "zh-CN") {
  if (!value) return "—";
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!parts) return value;
  if (locale === 'en') return `${parts[1]}-${parts[2]}-${parts[3]} ${parts[4]}:${parts[5]}`;
  return `${parts[1]}年${Number(parts[2])}月${Number(parts[3])}日 ${parts[4]}:${parts[5]}`;
}

export function folioStatus(value: number, locale: Locale = "zh-CN") {
  const labels = locale === 'en'
    ? ['Outstanding', 'Settled', 'Credit']
    : ['未结清', '已结清', '有待退余额'];
  return labels[value] || (locale === 'en' ? `Unknown (${value})` : `未知 (${value})`);
}

