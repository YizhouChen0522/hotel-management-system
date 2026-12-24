"use client";
import { useTranslations } from 'next-intl';
import { useEffect, useState } from "react";
import { AuthGate } from "@/components/auth/AuthGate";
import { bookingApi } from "@/features/booking/booking-api";
import { money } from "@/features/booking/format";
import type { RoomType } from "@/types/booking";
import { useLocale } from "@/i18n/LocaleProvider";
import { customerError } from "@/i18n/errors";
import { LocaleSwitcher } from "@/i18n/LocaleSwitcher";

export function RoomCatalog() {
  const { locale } = useLocale();
  const t = useTranslations('common');
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    bookingApi.roomTypes()
      .then(setRooms)
      .catch((reason: unknown) => setError(customerError(reason, locale, t('booking.roomError'))));
  }, [t, locale]);

  return <main className="catalog-page">
    <div className="customer-language-switch"><LocaleSwitcher /></div>
    <header className="page-title">
      <p className="eyebrow">{t('catalog.eyebrow')}</p>
      <h1>{t('catalog.heading')}</h1>
      <p>{t('catalog.description')}</p>
    </header>
    {error && <p className="form-error center-state">{error}</p>}
    <div className="room-grid">
      {rooms.map((room) => <article className="room-card" key={room.id}>
        <div>
          <p className="eyebrow">{t('catalog.roomTypeEyebrow')}</p>
          <h2>{room.name}</h2>
          <p>{room.description || t('catalog.fallback')}</p>
          <small>{t('booking.maxGuests')} {room.capacity} · {t('catalog.capacity')} {money(room.basePrice, 'CNY', locale)}</small>
        </div>
        <AuthGate label={t('catalog.cta')} target={`/booking?roomTypeId=${room.id}`} />
      </article>)}
    </div>
  </main>;
}
