"use client";
import { useTranslations } from 'next-intl'

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { Folio, FolioRefund, InvoiceView } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency, dateTime, folioStatus } from "./format";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';

import { customerError } from "@/i18n/errors";
import { folioItemDescriptionLabel, folioItemLabel, paymentState } from "@/i18n/status";

export function FolioDetail({ bookingId }: { bookingId: number }) {
  const locale = parseLocale(useIntlLocale());
  const a = useTranslations('account');
  const common = useTranslations('common');
  const statusT = useTranslations('common');
  const displayMoney = (value: number, code?: string) => currency(value, code, locale);
  const { session, clearLocalSession } = useAuth();
  const [folio, setFolio] = useState<Folio | null>(null);
  const [refunds, setRefunds] = useState<FolioRefund[]>([]);
  const [invoices, setInvoices] = useState<InvoiceView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundKey, setRefundKey] = useState("");
  const [requestingRefund, setRequestingRefund] = useState(false);
  const [refundError, setRefundError] = useState("");

  useEffect(() => {
    if (!session) return;
    let active = true;
    accountApi.folioByBooking(session.token, bookingId)
      .then(async (value) => {
        const [refundResult, invoiceResult] = await Promise.allSettled([
          accountApi.refunds(session.token, value.id),
          accountApi.invoicesByFolio(session.token, value.id),
        ]);
        if (!active) return;
        setFolio(value);
        if (refundResult.status === "fulfilled") setRefunds(refundResult.value);
        if (invoiceResult.status === "fulfilled") setInvoices(invoiceResult.value);
      })
      .catch((reason: unknown) => {
        if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
        if (active) setError(customerError(reason, locale, a("copy.could.not.load.the.stay.bill")));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, bookingId, clearLocalSession, locale, a]);

  const credit = folio ? Math.max(0, -Number(folio.balanceAmount)) : 0;
  const pendingRefund = refunds.some((refund) => refund.status === "PENDING");

  async function requestRefund() {
    if (!session || !folio || credit <= 0 || pendingRefund || requestingRefund || !refundReason.trim()) return;

    const key = refundKey || crypto.randomUUID();
    setRefundKey(key);
    setRefundError("");
    setRequestingRefund(true);

    try {
      await accountApi.requestRefund(session.token, folio.id, credit, refundReason.trim(), key);
      setRefunds(await accountApi.refunds(session.token, folio.id));
      setRefundKey("");
      setRefundReason("");
    } catch (reason) {
      setRefundError(customerError(reason, locale, a("copy.could.not.submit.the.refund.request")));
    } finally {
      setRequestingRefund(false);
    }
  }

  if (loading) return <section className="account-shell"><p className="quiet-empty">{a("copy.loading.stay.bill")}</p></section>;
  if (error || !folio) return <section className="account-shell"><p className="form-error">{error || a("copy.stay.bill.not.found")}</p><Link href="/folios">{a("copy.back.to.stay.bills")}</Link></section>;

  return (
    <section className="account-shell">
      <header className="account-heading"><div><p className="eyebrow">{common('label.folio')} #{folio.id}</p><h1>{a("copy.stay.bill.details")}</h1><p>{common('label.booking')} #{folio.bookingId} · {common('label.stay')} #{folio.stayId} · {folioStatus(folio.status, common)}</p></div></header>
      <dl className="amount-summary">
        <div><dt>{a("copy.total.charges")}</dt><dd>{displayMoney(folio.totalAmount, folio.currency)}</dd></div>
        <div><dt>{a("copy.paid")}</dt><dd>{displayMoney(folio.paidAmount, folio.currency)}</dd></div>
        <div><dt>{a("copy.refunded")}</dt><dd>{displayMoney(folio.refundedAmount, folio.currency)}</dd></div>
        <div><dt>{a("copy.transferred.to.accounts.receivable")}</dt><dd>{displayMoney(folio.arTransferredAmount, folio.currency)}</dd></div>
        <div className="emphasis"><dt>{a("copy.current.balance")}</dt><dd>{displayMoney(folio.balanceAmount, folio.currency)}</dd></div>
      </dl>

      <section className="sub-panel">
        <h2>{a("copy.bill.items")}</h2>
        <div className="data-table">
          {folio.items.map((item) => (
            <div className="data-row" key={item.id}>
              <span>{item.businessDate}</span>
              <span><strong>{folioItemDescriptionLabel(item.itemType, item.description, common)}</strong><small>{folioItemLabel(item.itemType, common)}</small></span>
              <span>{item.quantity} × {displayMoney(item.unitPrice, folio.currency)}</span>
              <b>{displayMoney(item.amount, folio.currency)}</b>
            </div>
          ))}
          {folio.items.length === 0 && <p className="quiet-empty">{a("copy.no.bill.items")}</p>}
        </div>
      </section>

      <div className="finance-columns">
        <section className="sub-panel"><h2>{a("copy.payments")}</h2>{folio.payments.map((payment) => <article className="record-row" key={payment.id}><div><strong>{paymentState(payment.paymentMethod, statusT)}</strong><small>{dateTime(payment.paidTime, locale)} · {paymentState(String(payment.status), statusT)}</small></div><b>{displayMoney(payment.amount, folio.currency)}</b></article>)}{folio.payments.length === 0 && <p className="quiet-empty">{a("copy.no.payments")}</p>}</section>
        <section className="sub-panel"><h2>{a("copy.refunds")}</h2>{refunds.map((refund) => <article className="record-row" key={refund.id}><div><strong>{paymentState(refund.status, statusT)}</strong><small>{refund.reason} · {dateTime(refund.createTime, locale)}</small></div><b>{displayMoney(refund.amount, refund.currency)}</b></article>)}{refunds.length === 0 && <p className="quiet-empty">{a("copy.no.refunds")}</p>}</section>
      </div>

      {credit > 0 && (
        <section className="sub-panel">
          <h2>{a("copy.request.a.wallet.refund")}</h2>
          <p>{a("copy.available.to.request")}{displayMoney(credit, folio.currency)}. {a("copy.the.hotel.will.review.your.request.once.approved.the.amount.is.credited.to.your.hotel.wallet")}</p>
          {pendingRefund ? (
            <p>{a("copy.a.refund.request.is.awaiting.review.please.wait.for.the.hotel.to.process.it")}</p>
          ) : (
            <>
              <label htmlFor="refund-reason">{a("copy.reason.for.refund")}</label>
              <textarea
                id="refund-reason"
                value={refundReason}
                maxLength={255}
                onChange={(event) => setRefundReason(event.target.value)}
              />
              <button type="button" disabled={requestingRefund || !refundReason.trim()} onClick={() => void requestRefund()}>
                {requestingRefund ? a("copy.submitting.progress") : a("copy.request.refund")}
              </button>
            </>
          )}
          {refundError && <p className="form-error" role="alert">{refundError}</p>}
        </section>
      )}

      <section className="sub-panel"><h2>{a("copy.invoices")}</h2>{invoices.map(({ invoice }) => <Link className="record-row" key={invoice.id} href={`/invoices/${invoice.id}`}><div><strong>{invoice.invoiceNumber}</strong><small>{dateTime(invoice.issuedTime, locale)}</small></div><span>{invoice.status === 0 ? a("copy.issued") : a("copy.voided")}</span></Link>)}{invoices.length === 0 && <p className="quiet-empty">{a("copy.no.invoice.has.been.issued.for.this.bill")}</p>}</section>
    </section>
  );
}

