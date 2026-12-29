"use client";
import { useTranslations } from 'next-intl'

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { InvoiceView } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency, dateTime } from "./format";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';

import { customerError } from "@/i18n/errors";

export function InvoiceList() {
  const locale = parseLocale(useIntlLocale());
  const a = useTranslations('account');
  const common = useTranslations('common');
  const { session, clearLocalSession } = useAuth();
  const [items, setItems] = useState<InvoiceView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    let active = true;
    async function load() {
      try {
        const stays = await accountApi.stays(session!.token, 1, 100);
        const folioResults = await Promise.allSettled(
          stays.items.map((stay) => accountApi.folioByBooking(session!.token, stay.bookingId)),
        );
        const folios = folioResults.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
        const invoiceResults = await Promise.allSettled(
          folios.map((folio) => accountApi.invoicesByFolio(session!.token, folio.id)),
        );
        if (active) {
          setItems(invoiceResults.flatMap((result) => result.status === "fulfilled" ? result.value : []));
        }
      } catch (reason) {
        if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
        if (active) setError(customerError(reason, locale, a("copy.could.not.load.invoices")));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [session, clearLocalSession, locale, a]);

  return (
    <section className="account-shell">
      <header className="account-heading"><div><p className="eyebrow"><Link href="/account">{common('nav.backAccount')}</Link></p><p className="eyebrow">{common('decor.invoices')}</p><h1>{a("copy.official.invoices")}</h1><p>{a("copy.an.invoice.is.an.immutable.snapshot.of.the.stay.bill.when.issued")}</p></div></header>
      {loading && <p className="quiet-empty">{a("copy.loading.invoices")}</p>}
      {error && <p className="form-error">{error}</p>}
      {!loading && !error && items.length === 0 && <p className="quiet-empty">{a("copy.no.invoices.have.been.issued.yet")}</p>}
      <div className="invoice-list">
        {items.map(({ invoice }) => (
          <Link href={`/invoices/${invoice.id}`} className="invoice-row" key={invoice.id}>
            <div><span>{invoice.status === 0 ? a("copy.issued") : a("copy.voided")}</span><strong>{invoice.invoiceNumber}</strong><small>{dateTime(invoice.issuedTime, locale)} · {common('label.booking')} #{invoice.bookingId}</small></div>
            <b>{currency(invoice.totalAmount, invoice.currency, locale)}</b>
          </Link>
        ))}
      </div>
    </section>
  );
}

