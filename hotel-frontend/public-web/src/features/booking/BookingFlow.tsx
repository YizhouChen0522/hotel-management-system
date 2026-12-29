"use client";
import { useTranslations } from 'next-intl';

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { bookingApi } from "@/features/booking/booking-api";
import { money } from "@/features/booking/format";
import { ClientApiError, requestKey } from "@/lib/api/client-fetch";
import type { Availability, Booking, CheckoutSession, PaymentAttempt, PublicQuote, RoomType } from "@/types/booking";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';
import { paymentState } from "@/i18n/status";
import { customerError } from "@/i18n/errors";

type Search = { roomTypeId: string; checkInDate: string; checkOutDate: string; guestCount: number };

const addDays = (date: string, offset: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};

export function BookingFlow() {
  const locale = parseLocale(useIntlLocale());
  const t = useTranslations('common');
  const statusT = useTranslations('common');
  const { session, clearLocalSession } = useAuth();
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [hotelDate, setHotelDate] = useState("");
  const [search, setSearch] = useState<Search>({ roomTypeId: "", checkInDate: "", checkOutDate: "", guestCount: 1 });
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [checkout, setCheckout] = useState<CheckoutSession | null>(null);
  const [attempt, setAttempt] = useState<PaymentAttempt | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkoutKey] = useState(() => requestKey("checkout"));
  const [attemptKey] = useState(() => requestKey("payment"));
  const [walletKey] = useState(() => requestKey("wallet"));
  const selected = useMemo(() => roomTypes.find((x) => x.id === Number(search.roomTypeId)), [roomTypes, search.roomTypeId]);

  useEffect(() => {
    bookingApi.timeContext().then((context) => {
      setHotelDate(context.hotelDate);
      setSearch((value) => ({
        ...value,
        checkInDate: value.checkInDate || addDays(context.hotelDate, 1),
        checkOutDate: value.checkOutDate || addDays(context.hotelDate, 2),
      }));
    }).catch(() => setError(t('booking.dateError')));
    bookingApi.roomTypes().then((items) => {
      setRoomTypes(items);
      const requested = new URLSearchParams(location.search).get("roomTypeId");
      const validRequested = items.some((item) => String(item.id) === requested) ? requested : null;
      setSearch((value) => ({ ...value, roomTypeId: value.roomTypeId || validRequested || String(items[0]?.id || "") }));
    }).catch(() => setError(t('booking.roomError')));
  }, [t]);

  const handleError = (reason: unknown) => {
    if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
    setError(customerError(reason, locale, reason instanceof Error ? reason.message : t('booking.requestError')));
  };

  async function searchRooms(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setQuote(null); setAvailability(null); setCheckout(null); setAttempt(null);
    try {
      const roomTypeId = Number(search.roomTypeId);
      if (!roomTypeId || search.checkInDate >= search.checkOutDate) throw new Error(t('booking.invalidDates'));
      if (selected && search.guestCount > selected.capacity) throw new Error(`${t('booking.overCapacity')} ${selected.capacity}`);
      const [stock, priced] = await Promise.all([
        bookingApi.availability(roomTypeId, search.checkInDate, search.checkOutDate),
        bookingApi.quote(roomTypeId, search.checkInDate, search.checkOutDate),
      ]);
      setAvailability(stock);
      setQuote(priced);
    } catch (reason) { handleError(reason); } finally { setBusy(false); }
  }

  const payload = (key: string) => ({
    roomTypeId: Number(search.roomTypeId), checkInDate: search.checkInDate,
    checkOutDate: search.checkOutDate, guestCount: search.guestCount, requestKey: key,
  });

  async function payWithProvider() {
    if (!session || !quote || !availability?.available) return;
    setBusy(true); setError("");
    try {
      const frozen = await bookingApi.createCheckout(session.token, payload(checkoutKey));
      setCheckout(frozen);
      const created = await bookingApi.createAttempt(session.token, frozen.id, { provider: "MOCK", requestKey: attemptKey });
      setAttempt(created);
      if (created.bookingId) setBooking(await bookingApi.booking(session.token, created.bookingId));
    } catch (reason) { handleError(reason); } finally { setBusy(false); }
  }

  async function refreshPayment() {
    if (!session || !attempt) return;
    setBusy(true); setError("");
    try {
      const current = await bookingApi.attempt(session.token, attempt.id);
      setAttempt(current);
      if (current.bookingId && current.fulfillmentStatus === "COMPLETED") {
        setBooking(await bookingApi.booking(session.token, current.bookingId));
      }
    } catch (reason) { handleError(reason); } finally { setBusy(false); }
  }

  async function payWithWallet() {
    if (!session || !quote || !availability?.available) return;
    setBusy(true); setError("");
    try { setBooking(await bookingApi.createWalletBooking(session.token, payload(walletKey))); }
    catch (reason) { handleError(reason); } finally { setBusy(false); }
  }

  if (booking) return <section className="booking-panel confirmation-panel">
    <p className="eyebrow"><Link href="/">{t('nav.backHome')}</Link></p><p className="eyebrow">{t('decor.reservationReceived')}</p><h1>{t('booking.created')}</h1>
    <p>{t('booking.number')} <strong>#{booking.id}</strong> · {t('booking.amount')} {money(booking.totalPrice, 'CNY', locale)}. {t('booking.nextStep')}</p>
    <div className="form-actions"><Link className="button-primary" href={`/bookings/${booking.id}`}>{t('booking.details')}</Link><Link className="button-secondary" href="/bookings">{t('nav.bookings')}</Link></div>
  </section>;

  return <div className="booking-grid">
    <form className="booking-panel" onSubmit={searchRooms}>
      <p className="eyebrow"><Link href="/">{t('nav.backHome')}</Link></p><p className="eyebrow">{t('decor.planYourStay')}</p><h1>{t('booking.find')}</h1>
      <div className="form-grid">
        <label>{t('booking.roomType')}<select value={search.roomTypeId} onChange={(e) => setSearch({ ...search, roomTypeId: e.target.value })} required>{roomTypes.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
        <label>{t('booking.guests')}<input type="number" min={1} max={selected?.capacity || 20} value={search.guestCount} onChange={(e) => setSearch({ ...search, guestCount: Number(e.target.value) })}/></label>
        <label>{t('booking.arrival')}<input type="date" min={hotelDate} value={search.checkInDate} onChange={(e) => setSearch({ ...search, checkInDate: e.target.value })} required disabled={!hotelDate}/></label>
        <label>{t('booking.departure')}<input type="date" min={search.checkInDate} value={search.checkOutDate} onChange={(e) => setSearch({ ...search, checkOutDate: e.target.value })}/></label>
      </div>
      <button className="button-primary" disabled={busy || !search.roomTypeId}>{busy ? t('booking.searching') : t('booking.search')}</button>
      {selected && <p className="form-help">{selected.description || ""} · {t('booking.maxGuests')} {selected.capacity}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>

    <section className="booking-panel quote-panel">
      <p className="eyebrow">{t('decor.serverQuote')}</p><h2>{t('booking.quote')}</h2>
      {!quote && <p className="quiet-empty compact">{t('booking.quoteEmpty')}</p>}
      {quote && availability && <>
        <div className={availability.available ? "availability available" : "availability unavailable"}>{availability.available ? `${availability.availableRoomCount} ${t('booking.available')}` : t('booking.unavailable')}</div>
        <dl className="quote-lines">{quote.nightlyRates.map((night) => <div key={night.date}><dt>{night.date}</dt><dd>{money(night.price, 'CNY', locale)}</dd></div>)}<div className="quote-total"><dt>{quote.nights} {t('booking.nightsTotal')}</dt><dd>{money(quote.totalPrice, 'CNY', locale)}</dd></div></dl>
        <p className="form-help">{t('booking.quoteNotice')}</p>
        {availability.available && !attempt && <div className="payment-options">
          <button className="button-primary" type="button" disabled={busy} onClick={payWithProvider}>{t('booking.providerPayment')}</button>
          <button className="button-secondary" type="button" disabled={busy} onClick={payWithWallet}>{t('booking.walletPayment')}</button>
        </div>}
      </>}
      {checkout && <div className="payment-state"><strong>{t('booking.checkoutSession')} #{checkout.id}</strong><span>{t('booking.lockedAmount')} {money(checkout.quotedTotal, checkout.currency, locale)}</span><span>{t('booking.expires')} {checkout.expiresAt.replace("T", " ")}</span></div>}
      {attempt && <div className="payment-state"><strong>{t('booking.paymentStatus')}: {paymentState(attempt.status, statusT)}</strong><span>{t('booking.fulfillmentStatus')}: {paymentState(attempt.fulfillmentStatus, statusT)}</span><span>{t('booking.merchantPayment')}: {attempt.merchantPaymentNo}</span><button className="button-secondary" type="button" disabled={busy} onClick={refreshPayment}>{t('booking.refreshPayment')}</button><small>{t('booking.mockNotice')}</small></div>}
    </section>
  </div>;
}
