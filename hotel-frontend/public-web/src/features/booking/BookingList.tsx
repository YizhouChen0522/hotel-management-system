"use client";
import { useTranslations } from 'next-intl';
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { bookingApi } from "@/features/booking/booking-api";
import { dateText, money, statusText } from "@/features/booking/format";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';
import { customerError } from "@/i18n/errors";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { PageResult, Booking } from "@/types/booking";

export function BookingList() {
  const locale = parseLocale(useIntlLocale());
  const t = useTranslations('common');
  const { session, clearLocalSession } = useAuth();
  const [data, setData] = useState<PageResult<Booking> | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session) return;
    bookingApi.myBookings(session.token, page).then(setData).catch((e: unknown) => {
      if (e instanceof ClientApiError && e.status === 401) clearLocalSession();
      setError(customerError(e, locale, t('booking.requestError')));
    });
  }, [session, page, clearLocalSession, t, locale]);
  return <section className="list-panel"><div className="list-heading"><div><p className="eyebrow"><Link href="/account">{t('nav.backAccount')}</Link></p><p className="eyebrow">{t('decor.myReservations')}</p><h1>{t('nav.bookings')}</h1></div><Link className="button-primary" href="/booking">{t('bookings.new')}</Link></div>
    {error && <p className="form-error">{error}</p>}
    {data && data.items.length === 0 && <p className="quiet-empty compact">{t('bookings.empty')}</p>}
    <div className="booking-list">{data?.items.map((item) => <Link href={`/bookings/${item.id}`} className="booking-row" key={item.id}><div><small>#{item.id}</small><h2>{item.roomTypeName || `${t('booking.roomType')} ${item.roomTypeId}`}</h2><p>{dateText(item.checkInDate, locale)} — {dateText(item.checkOutDate, locale)} · {item.guestCount} {t('booking.guests')}</p></div><div><span className={`status status-${item.status}`}>{statusText(item.status, t)}</span><strong>{money(item.totalPrice, 'CNY', locale)}</strong></div></Link>)}</div>
    {data && data.total > 0 && <nav className="pagination"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('bookings.previous')}</button><span>{data.page} {t('bookings.page')} · {t('bookings.total')} {data.total} {t('bookings.records')}</span><button disabled={!data.hasNext} onClick={() => setPage(page + 1)}>{t('bookings.next')}</button></nav>}
  </section>;
}
