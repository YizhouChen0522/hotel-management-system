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
import { reservationSourceLabel } from "@/i18n/status";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { Booking, DepositBalance } from "@/types/booking";
import type { Folio } from "@/types/financial";
import { accountApi } from "@/features/account/account-api";

export function BookingDetail({ id }: { id: number }) {
  const locale = parseLocale(useIntlLocale());
  const t = useTranslations('common');
  const { session, clearLocalSession } = useAuth();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [deposit, setDeposit] = useState<DepositBalance | null>(null);
  const [folio, setFolio] = useState<Folio | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!session) return;
    let active = true;
    bookingApi.booking(session.token, id).then(async (value) => {
      if (!active) return;
      setBooking(value);
      try {
        const balance = await bookingApi.deposit(session.token, id);
        if (active) setDeposit(balance);
      } catch {
        if (active) setDeposit(null);
      }
      if (value.status === 1) {
        try {
          const bill = await accountApi.folioByBooking(session.token, id);
          if (active) setFolio(bill);
        } catch {
          if (active) setFolio(null);
        }
      } else if (active) {
        setFolio(null);
      }
    }).catch((reason: unknown) => {
      if (!active) return;
      if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
      setError(customerError(reason, locale, t('booking.requestError')));
    });
    return () => { active = false; };
  }, [session, id, clearLocalSession, t, locale]);
  async function cancel() {
    if (!session || !booking || !confirm(t('booking.cancelConfirm'))) return;
    setBusy(true); setError("");
    try { setBooking(await bookingApi.cancel(session.token, booking.id)); setDeposit(await bookingApi.deposit(session.token, booking.id)); }
    catch (reason) { setError(customerError(reason, locale, t('booking.cancelFailed'))); } finally { setBusy(false); }
  }
  if (error && !booking) return <section className="detail-panel"><p className="form-error">{error}</p><Link href="/bookings">{t('booking.back')}</Link></section>;
  if (!booking) return <section className="detail-panel">{t('booking.loading')}</section>;
  return <section className="detail-panel"><div className="detail-heading"><div><p className="eyebrow">{t('decor.reservationNumber')}{booking.id}</p><h1>{booking.roomTypeName || `${t('booking.roomType')} ${booking.roomTypeId}`}</h1></div><span className={`status status-${booking.status}`}>{statusText(booking.status, t)}</span></div>
    <dl className="detail-grid"><div><dt>{t('booking.arrival')}</dt><dd>{dateText(booking.checkInDate, locale)}</dd></div><div><dt>{t('booking.departure')}</dt><dd>{dateText(booking.checkOutDate, locale)}</dd></div><div><dt>{t('booking.guests')}</dt><dd>{booking.guestCount}</dd></div><div><dt>{t('booking.contractAmount')}</dt><dd>{money(booking.totalPrice, 'CNY', locale)}</dd></div><div><dt>{t('booking.source')}</dt><dd>{reservationSourceLabel(booking.reservationSource, t)}</dd></div><div><dt>{t('booking.reservedRoom')}</dt><dd>{booking.reservedRoomNumber || t('booking.unassigned')}</dd></div></dl>
    <div className="deposit-card"><h2>{t('booking.deposit')}</h2>{deposit ? <dl className="quote-lines"><div><dt>{t('booking.depositReceived')}</dt><dd>{money(deposit.received, 'CNY', locale)}</dd></div><div><dt>{t('booking.refunded')}</dt><dd>{money(deposit.refunded + deposit.externalRefunded, 'CNY', locale)}</dd></div><div><dt>{t('booking.transferred')}</dt><dd>{money(deposit.transferred, 'CNY', locale)}</dd></div><div className="quote-total"><dt>{t('booking.depositAvailable')}</dt><dd>{money(deposit.available, 'CNY', locale)}</dd></div></dl> : <p>{t('booking.depositUnavailable')}</p>}</div>
    {error && <p className="form-error">{error}</p>}
    <div className="form-actions"><Link className="button-secondary" href="/bookings">{t('booking.backToList')}</Link>{folio && <Link className="button-primary" href={`/folios/${booking.id}`}>{t('booking.viewFolio')}</Link>}{[0, 1].includes(booking.status) && <button className="danger-button" disabled={busy} onClick={cancel}>{busy ? t('booking.cancelling') : t('booking.cancel')}</button>}</div>
  </section>;
}
