"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { InvoiceView } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency, dateTime } from "./format";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAccountText } from "@/i18n/account-messages";
import { customerError } from "@/i18n/errors";

export function InvoiceDetail({ id }: { id: number }) {
  const { locale } = useLocale();
  const a = useAccountText();
  const displayMoney = (value: number, code: string) => currency(value, code, locale);
  const { session, logout } = useAuth();
  const [view, setView] = useState<InvoiceView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    accountApi.invoice(session.token, id)
      .then(setView)
      .catch((reason: unknown) => {
        if (reason instanceof ClientApiError && reason.status === 401) logout();
        setError(customerError(reason, locale, a('发票加载失败')));
      });
  }, [session, id, logout, locale, a]);

  if (error) return <section className="account-shell"><p className="form-error">{error}</p><Link href="/invoices">{a('返回发票列表')}</Link></section>;
  if (!view) return <section className="account-shell"><p className="quiet-empty">{a('正在读取发票…')}</p></section>;
  const { invoice, lines } = view;

  return (
    <section className="account-shell invoice-sheet">
      <header className="invoice-heading">
        <div><p className="eyebrow">OFFICIAL INVOICE</p><h1>{invoice.invoiceNumber}</h1><p>{invoice.status === 0 ? a('已开具') : a('已作废')}</p></div>
        <strong>{displayMoney(invoice.totalAmount, invoice.currency)}</strong>
      </header>
      <dl className="profile-strip">
        <div><dt>{a('收件人')}</dt><dd>{invoice.recipientName}</dd></div>
        <div><dt>{a('开具时间')}</dt><dd>{dateTime(invoice.issuedTime, locale)}</dd></div>
        <div><dt>Booking</dt><dd>#{invoice.bookingId}</dd></div>
        <div><dt>Folio</dt><dd>#{invoice.folioId}</dd></div>
      </dl>
      {invoice.status !== 0 && <div className="void-notice"><strong>{a('该发票已作废')}</strong><span>{invoice.voidReason || a('未提供原因')} · {dateTime(invoice.voidedTime, locale)}</span></div>}
      <div className="data-table">
        {lines.map((line) => (
          <div className="data-row" key={line.id}>
            <span>{line.lineNumber}</span>
            <span><strong>{line.description}</strong><small>{line.itemType} · {line.businessDate}</small></span>
            <span>{line.quantity} × {displayMoney(line.unitPrice, invoice.currency)}</span>
            <b>{displayMoney(line.amount, invoice.currency)}</b>
          </div>
        ))}
      </div>
      <div className="invoice-total"><span>{a('金额')}</span><strong>{displayMoney(invoice.totalAmount, invoice.currency)}</strong></div>
      <div className="form-actions"><Link className="button-secondary" href="/invoices">{a('返回发票列表')}</Link><Link className="button-secondary" href={`/folios/${invoice.bookingId}`}>{a('查看关联账单')}</Link></div>
    </section>
  );
}

