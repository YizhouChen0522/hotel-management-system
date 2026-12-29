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
import { folioItemDescriptionLabel, folioItemLabel } from "@/i18n/status";

export function InvoiceDetail({ id }: { id: number }) {
  const locale = parseLocale(useIntlLocale());
  const a = useTranslations('account');
  const common = useTranslations('common');
  const displayMoney = (value: number, code: string) => currency(value, code, locale);
  const { session, clearLocalSession } = useAuth();
  const [view, setView] = useState<InvoiceView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    accountApi.invoice(session.token, id)
      .then(setView)
      .catch((reason: unknown) => {
        if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
        setError(customerError(reason, locale, a("copy.could.not.load.invoices")));
      });
  }, [session, id, clearLocalSession, locale, a]);

  if (error) return <section className="account-shell"><p className="form-error">{error}</p><Link href="/invoices">{a("copy.back.to.invoices")}</Link></section>;
  if (!view) return <section className="account-shell"><p className="quiet-empty">{a("copy.loading.invoices")}</p></section>;
  const { invoice, lines } = view;

  return (
    <section className="account-shell invoice-sheet">
      <header className="invoice-heading">
        <div><p className="eyebrow">{common('decor.officialInvoice')}</p><h1>{invoice.invoiceNumber}</h1><p>{invoice.status === 0 ? a("copy.issued") : a("copy.voided")}</p></div>
        <strong>{displayMoney(invoice.totalAmount, invoice.currency)}</strong>
      </header>
      <dl className="profile-strip">
        <div><dt>{a("copy.recipient")}</dt><dd>{invoice.recipientName}</dd></div>
        <div><dt>{a("copy.invoice.issued.at")}</dt><dd>{dateTime(invoice.issuedTime, locale)}</dd></div>
        <div><dt>{common('label.booking')}</dt><dd>#{invoice.bookingId}</dd></div>
        <div><dt>{common('label.folio')}</dt><dd>#{invoice.folioId}</dd></div>
      </dl>
      {invoice.status !== 0 && <div className="void-notice"><strong>{a("copy.this.invoice.is.void")}</strong><span>{invoice.voidReason || a("copy.no.reason.provided")} · {dateTime(invoice.voidedTime, locale)}</span></div>}
      <div className="data-table">
        {lines.map((line) => (
          <div className="data-row" key={line.id}>
            <span>{line.lineNumber}</span>
            <span><strong>{folioItemDescriptionLabel(line.itemType, line.description, common)}</strong><small>{folioItemLabel(line.itemType, common)} · {line.businessDate}</small></span>
            <span>{line.quantity} × {displayMoney(line.unitPrice, invoice.currency)}</span>
            <b>{displayMoney(line.amount, invoice.currency)}</b>
          </div>
        ))}
      </div>
      <div className="invoice-total"><span>{a("copy.amount")}</span><strong>{displayMoney(invoice.totalAmount, invoice.currency)}</strong></div>
      <div className="form-actions"><Link className="button-secondary" href="/invoices">{a("copy.back.to.invoices")}</Link><Link className="button-secondary" href={`/folios/${invoice.bookingId}`}>{a("copy.view.related.bill")}</Link></div>
    </section>
  );
}

