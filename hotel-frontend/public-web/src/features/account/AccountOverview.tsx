"use client";
import { useTranslations } from 'next-intl';

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ClientApiError } from "@/lib/api/client-fetch";
import type { WalletAccount } from "@/types/financial";
import { accountApi } from "./account-api";
import { currency } from "./format";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';
import { customerError } from "@/i18n/errors";

export function AccountOverview() {
  const locale = parseLocale(useIntlLocale());
  const t = useTranslations('common');
  const { session, logout } = useAuth();
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [error, setError] = useState("");
  const walletStatus = wallet?.status === 'ACTIVE' ? t('account.walletActive')
    : wallet?.status === 'FROZEN' ? t('account.walletFrozen')
      : wallet?.status === 'CLOSED' ? t('account.walletClosed') : '';

  useEffect(() => {
    if (!session) return;
    accountApi.wallet(session.token)
      .then(setWallet)
      .catch((reason: unknown) => {
        if (reason instanceof ClientApiError && reason.status === 401) logout();
        setError(customerError(reason, locale, t('account.error')));
      });
  }, [session, logout, t, locale]);

  return (
    <section className="account-shell">
      <header className="account-heading">
        <div>
          <p className="eyebrow"><Link href="/">{t('nav.backHome')}</Link></p><p className="eyebrow">{t('decor.customerAccount')}</p>
          <h1>{t('account.welcome')}, {session?.user.realName || session?.user.username}</h1>
          <p>{session?.user.email}</p>
        </div>
        <button className="button-secondary" onClick={logout}>{t('nav.logout')}</button>
      </header>

      {error && <p className="form-error">{error}</p>}
      <div className="account-cards">
        <Link href="/wallet" className="account-card featured">
          <span>{t('account.wallet')}</span>
          <strong>{wallet ? currency(wallet.balance, wallet.currency, locale) : t('account.loading')}</strong>
          <small>{wallet ? `${t('account.status')}: ${walletStatus}` : t('account.walletHint')}</small>
        </Link>
        <Link href="/bookings" className="account-card">
          <span>{t('nav.bookings')}</span>
          <strong>{t('nav.bookings')}</strong>
          <small>{t('account.bookingHint')}</small>
        </Link>
        <Link href="/folios" className="account-card">
          <span>{t('account.bills')}</span>
          <strong>{t('account.bills')}</strong>
          <small>{t('account.billHint')}</small>
        </Link>
        <Link href="/invoices" className="account-card">
          <span>{t('account.invoices')}</span>
          <strong>{t('account.invoices')}</strong>
          <small>{t('account.invoiceHint')}</small>
        </Link>
      </div>

      <dl className="profile-strip">
        <div><dt>{t('account.username')}</dt><dd>{session?.user.username}</dd></div>
        <div><dt>{t('account.phone')}</dt><dd>{session?.user.phone || t('account.notProvided')}</dd></div>
        <div><dt>{t('account.accountStatus')}</dt><dd>{session?.user.status === 1 ? t('account.active') : t('account.restricted')}</dd></div>
      </dl>
    </section>
  );
}

