"use client";
import { useTranslations } from 'next-intl'

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { Folio } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency, folioStatus } from "./format";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';

import { customerError } from "@/i18n/errors";

export function FolioList() {
  const locale = parseLocale(useIntlLocale());
  const a = useTranslations('account');
  const common = useTranslations('common');
  const { session, clearLocalSession } = useAuth();
  const [folios, setFolios] = useState<Folio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    let active = true;
    async function load() {
      try {
        const stays = await accountApi.stays(session!.token, 1, 100);
        const results = await Promise.allSettled(
          stays.items.map((stay) => accountApi.folioByBooking(session!.token, stay.bookingId)),
        );
        if (active) {
          setFolios(results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []));
        }
      } catch (reason) {
        if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
        if (active) setError(customerError(reason, locale, a("copy.could.not.load.the.stay.bill")));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [session, clearLocalSession, locale, a]);

  return (
    <section className="account-shell">
      <header className="account-heading"><div><p className="eyebrow"><Link href="/account">{common('nav.backAccount')}</Link></p><p className="eyebrow">{common('decor.stayFolios')}</p><h1>{a("copy.stay.bills")}</h1></div></header>
      {loading && <p className="quiet-empty">{a("copy.loading.stay.bill")}</p>}
      {error && <p className="form-error">{error}</p>}
      {!loading && !error && folios.length === 0 && <p className="quiet-empty">{a("copy.no.stay.bills.yet.a.booking.is.not.a.final.stay.bill")}</p>}
      <div className="folio-grid">
        {folios.map((folio) => (
          <Link key={folio.id} href={`/folios/${folio.bookingId}`} className="folio-card">
            <div><span>{common('label.folio')} #{folio.id}</span><small>{common('label.booking')} #{folio.bookingId} · {folioStatus(folio.status, common)}</small></div>
            <strong>{currency(folio.totalAmount, folio.currency, locale)}</strong>
            <dl>
              <div><dt>{a("copy.paid")}</dt><dd>{currency(folio.paidAmount, folio.currency, locale)}</dd></div>
              <div><dt>{a("copy.balance")}</dt><dd>{currency(folio.balanceAmount, folio.currency, locale)}</dd></div>
            </dl>
            <span className="text-link">{a("copy.view.bill.details")}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

