"use client";
import Link from "next/link"; import { useTranslations } from 'next-intl'

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError, requestKey } from "@/lib/api/client-fetch";
import type { WalletAccount, WalletTopUp, WalletTransaction } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency, dateTime } from "./format";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';

import { customerError } from "@/i18n/errors";
import { paymentState, walletSourceLabel } from "@/i18n/status";

export function WalletPanel() {
  const locale = parseLocale(useIntlLocale());
  const a = useTranslations('account');
  const common = useTranslations('common');
  const statusT = useTranslations('common');
  const { session, clearLocalSession } = useAuth();
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [topUps, setTopUps] = useState<WalletTopUp[]>([]);
  const [amount, setAmount] = useState("");
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false);
  const [hasMoreTopUps, setHasMoreTopUps] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const [account, ledger, requests] = await Promise.all([
        accountApi.wallet(session.token),
        accountApi.walletTransactions(session.token),
        accountApi.walletTopUps(session.token),
      ]);
      setWallet(account);
      setTransactions(ledger);
      setTopUps(requests);
      setHasMoreTransactions(ledger.length === 100);
      setHasMoreTopUps(requests.length === 100);
    } catch (reason) {
      if (reason instanceof ClientApiError && reason.status === 401) clearLocalSession();
      setError(customerError(reason, locale, a("copy.could.not.load.your.wallet")));
    } finally {
      setLoading(false);
    }
  }, [session, clearLocalSession, locale, a]);

  async function loadMoreTransactions() {
    if (!session || transactions.length === 0) return;
    setLoadingMore(true);
    setError("");
    try {
      const next = await accountApi.walletTransactions(
        session.token,
        transactions[transactions.length - 1].id,
      );
      setTransactions((current) => [
        ...current,
        ...next.filter((item) => !current.some((existing) => existing.id === item.id)),
      ]);
      setHasMoreTransactions(next.length === 100);
    } catch (reason) {
      setError(customerError(reason, locale, a("copy.could.not.load.wallet.transactions")));
    } finally {
      setLoadingMore(false);
    }
  }

  async function loadMoreTopUps() {
    if (!session || topUps.length === 0) return;
    setLoadingMore(true);
    setError("");
    try {
      const next = await accountApi.walletTopUps(
        session.token,
        topUps[topUps.length - 1].id,
      );
      setTopUps((current) => [
        ...current,
        ...next.filter((item) => !current.some((existing) => existing.id === item.id)),
      ]);
      setHasMoreTopUps(next.length === 100);
    } catch (reason) {
      setError(customerError(reason, locale, a("copy.could.not.load.top.up.requests")));
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(a("copy.enter.a.valid.top.up.amount"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await accountApi.requestTopUp(
        session.token,
        numericAmount,
        requestKey("wallet_topup"),
      );
      setTopUps((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setAmount("");
    } catch (reason) {
      setError(customerError(reason, locale, a("copy.could.not.submit.the.top.up.request")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-shell">
      <header className="account-heading">
        <div><p className="eyebrow"><Link href="/account">{common('nav.backAccount')}</Link></p><p className="eyebrow">{common('decor.customerWallet')}</p><h1>{a("copy.wallet")}</h1></div>
        <button className="button-secondary" onClick={() => void load()}>{a("copy.refresh")}</button>
      </header>
      {loading && <p className="quiet-empty">{a("copy.loading.wallet")}</p>}
      {error && <p className="form-error">{error}</p>}
      {wallet && (
        <div className="wallet-balance">
          <span>{a("copy.available.balance")}</span>
          <strong>{currency(wallet.balance, wallet.currency, locale)}</strong>
          <small>{paymentState(wallet.status, statusT)}</small>
        </div>
      )}

      <div className="finance-columns">
        <section className="sub-panel">
          <h2>{a("copy.top.up.requests")}</h2>
          <form onSubmit={submit} className="inline-form">
            <label>{a("copy.amount")}<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" /></label>
            <button className="button-primary" disabled={busy}>{busy ? a("copy.submitting") : a("copy.submit.request")}</button>
          </form>
          <p className="form-help">{a("wallet.topUpPendingNotice")}</p>
          <div className="record-list">
            {topUps.length === 0 && !loading && <p className="quiet-empty">{a("copy.no.top.up.requests.yet")}</p>}
            {topUps.map((item) => (
              <article key={item.id} className="record-row">
                <div><strong>{currency(item.amount, wallet?.currency, locale)}</strong><small>{dateTime(item.createTime, locale)}</small></div>
                <span className={`text-status ${item.status.toLowerCase()}`}>{paymentState(item.status, statusT)}</span>
              </article>
            ))}
            {hasMoreTopUps && (
              <button className="button-secondary" disabled={loadingMore} onClick={loadMoreTopUps}>
                {a("copy.load.more.top.up.requests")}
              </button>
            )}
          </div>
        </section>

        <section className="sub-panel">
          <h2>{a("copy.transactions")}</h2>
          <div className="record-list">
            {transactions.length === 0 && !loading && <p className="quiet-empty">{a("copy.no.wallet.transactions.yet")}</p>}
            {transactions.map((item) => (
              <article key={item.id} className="record-row">
                <div><strong>{paymentState(item.type, statusT)}</strong><small>{walletSourceLabel(item.sourceType, statusT)} · {dateTime(item.createTime, locale)}</small></div>
                <div className="money-stack"><b>{currency(item.amount, wallet?.currency, locale)}</b><small>{a("copy.balance")} {currency(item.balanceAfter, wallet?.currency, locale)}</small></div>
              </article>
            ))}
            {hasMoreTransactions && (
              <button className="button-secondary" disabled={loadingMore} onClick={loadMoreTransactions}>
                {a("copy.load.more.transactions")}
              </button>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

