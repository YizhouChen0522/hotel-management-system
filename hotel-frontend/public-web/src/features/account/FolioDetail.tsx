"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { Folio, FolioRefund, InvoiceView } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency, dateTime, folioStatus } from "./format";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAccountText } from "@/i18n/account-messages";
import { customerError } from "@/i18n/errors";
import { paymentState } from "@/i18n/status";

export function FolioDetail({ bookingId }: { bookingId: number }) {
  const { locale } = useLocale();
  const a = useAccountText();
  const displayMoney = (value: number, code?: string) => currency(value, code, locale);
  const { session, logout } = useAuth();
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
        if (reason instanceof ClientApiError && reason.status === 401) logout();
        if (active) setError(customerError(reason, locale, a('账单加载失败')));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, bookingId, logout, locale, a]);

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
      setRefundError(customerError(reason, locale, a('退款申请失败')));
    } finally {
      setRequestingRefund(false);
    }
  }

  if (loading) return <section className="account-shell"><p className="quiet-empty">{a('正在读取账单…')}</p></section>;
  if (error || !folio) return <section className="account-shell"><p className="form-error">{error || a('账单不存在')}</p><Link href="/folios">{a('返回账单列表')}</Link></section>;

  return (
    <section className="account-shell">
      <header className="account-heading"><div><p className="eyebrow">FOLIO #{folio.id}</p><h1>{a('住宿账单明细')}</h1><p>Booking #{folio.bookingId} · Stay #{folio.stayId} · {folioStatus(folio.status, locale)}</p></div></header>
      <dl className="amount-summary">
        <div><dt>{a('消费总额')}</dt><dd>{displayMoney(folio.totalAmount, folio.currency)}</dd></div>
        <div><dt>{a('已支付')}</dt><dd>{displayMoney(folio.paidAmount, folio.currency)}</dd></div>
        <div><dt>{a('已退款')}</dt><dd>{displayMoney(folio.refundedAmount, folio.currency)}</dd></div>
        <div><dt>{a('AR 转出')}</dt><dd>{displayMoney(folio.arTransferredAmount, folio.currency)}</dd></div>
        <div className="emphasis"><dt>{a('当前余额')}</dt><dd>{displayMoney(folio.balanceAmount, folio.currency)}</dd></div>
      </dl>

      <section className="sub-panel">
        <h2>{a('账单项目')}</h2>
        <div className="data-table">
          {folio.items.map((item) => (
            <div className="data-row" key={item.id}>
              <span>{item.businessDate}</span>
              <span><strong>{item.description || item.itemType}</strong><small>{item.itemType}</small></span>
              <span>{item.quantity} × {displayMoney(item.unitPrice, folio.currency)}</span>
              <b>{displayMoney(item.amount, folio.currency)}</b>
            </div>
          ))}
          {folio.items.length === 0 && <p className="quiet-empty">{a('暂无账单项目。')}</p>}
        </div>
      </section>

      <div className="finance-columns">
        <section className="sub-panel"><h2>{a('支付')}</h2>{folio.payments.map((payment) => <article className="record-row" key={payment.id}><div><strong>{paymentState(payment.paymentMethod, locale)}</strong><small>{dateTime(payment.paidTime, locale)} · {paymentState(String(payment.status), locale)}</small></div><b>{displayMoney(payment.amount, folio.currency)}</b></article>)}{folio.payments.length === 0 && <p className="quiet-empty">{a('暂无支付记录。')}</p>}</section>
        <section className="sub-panel"><h2>{a('退款')}</h2>{refunds.map((refund) => <article className="record-row" key={refund.id}><div><strong>{paymentState(refund.status, locale)}</strong><small>{refund.reason} · {dateTime(refund.createTime, locale)}</small></div><b>{displayMoney(refund.amount, refund.currency)}</b></article>)}{refunds.length === 0 && <p className="quiet-empty">{a('暂无退款记录。')}</p>}</section>
      </div>

      {credit > 0 && (
        <section className="sub-panel">
          <h2>{a('申请钱包退款')}</h2>
          <p>{a('当前可申请金额：')}{displayMoney(credit, folio.currency)}. {a('申请由酒店审核，确认后计入您的酒店钱包。')}</p>
          {pendingRefund ? (
            <p>{a('已有待审核退款申请，请等待酒店处理。')}</p>
          ) : (
            <>
              <label htmlFor="refund-reason">{a('退款原因')}</label>
              <textarea
                id="refund-reason"
                value={refundReason}
                maxLength={255}
                onChange={(event) => setRefundReason(event.target.value)}
              />
              <button type="button" disabled={requestingRefund || !refundReason.trim()} onClick={() => void requestRefund()}>
                {requestingRefund ? a('正在提交…') : a('提交退款申请')}
              </button>
            </>
          )}
          {refundError && <p className="form-error" role="alert">{refundError}</p>}
        </section>
      )}

      <section className="sub-panel"><h2>{a('发票')}</h2>{invoices.map(({ invoice }) => <Link className="record-row" key={invoice.id} href={`/invoices/${invoice.id}`}><div><strong>{invoice.invoiceNumber}</strong><small>{dateTime(invoice.issuedTime, locale)}</small></div><span>{invoice.status === 0 ? a('已开具') : a('已作废')}</span></Link>)}{invoices.length === 0 && <p className="quiet-empty">{a('此账单尚未开具发票。')}</p>}</section>
    </section>
  );
}

