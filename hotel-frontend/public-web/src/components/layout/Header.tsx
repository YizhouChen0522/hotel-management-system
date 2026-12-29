"use client";
import { useLocale as useIntlLocale, useTranslations } from 'next-intl';

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import type { PublicNavigation } from "@/types/cms";
import { AuthGate } from "@/components/auth/AuthGate";
import { LocaleSwitcher } from "@/i18n/LocaleSwitcher";
import { parseLocale } from "@/i18n/locale";
import { customerError } from "@/i18n/errors";

export function Header({
    hotelName,
}: {
    navigation?: PublicNavigation[];
    hotelName?: string;
}) {
    const [open, setOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [logoutErrorCause, setLogoutErrorCause] = useState<unknown>(null);
    const { session, logout } = useAuth();
    const locale = parseLocale(useIntlLocale());
    const t = useTranslations('common');
    const logoutError = logoutErrorCause ? customerError(logoutErrorCause, locale, t('nav.logout')) : "";

    async function handleLogout() {
        if (loggingOut) return;
        setLoggingOut(true);
        setLogoutErrorCause(null);
        try {
            await logout();
        } catch (reason) {
            setLogoutErrorCause(reason);
        } finally {
            setLoggingOut(false);
        }
    }

    useEffect(() => {
        const onScroll = () => setScrolled(scrollY > 40);
        onScroll();
        addEventListener("scroll", onScroll, { passive: true });
        return () => removeEventListener("scroll", onScroll);
    }, []);

    return (
        <header className={scrolled ? "site-header scrolled" : "site-header"}>
            <div className="header-inner">
                <Link href="/" className="wordmark">
                    <span>{hotelName || 'Hotel'}</span>
                    <small>{t('decor.tagline')}</small>
                </Link>

                <button
                    className="menu-toggle"
                    onClick={() => setOpen(!open)}
                    aria-label={t('nav.menu')}
                >
                    ☰
                </button>

                <nav className={open ? 'main-nav open' : 'main-nav'}>
                    <Link className="nav-link" href="/hotel">{t('nav.hotel')}</Link>
                    <Link className="nav-link" href="/rooms">{t('nav.rooms')}</Link>
                    <AuthGate label={t('nav.booking')} target="/booking" className="nav-link" />
                    <Link className="nav-link" href="/dynamic">{t('nav.dynamic')}</Link>

                    <LocaleSwitcher />

                    {session ? (
                        <>
                            <Link className="nav-link" href="/bookings">{t('nav.bookings')}</Link>
                            <Link className="nav-link" href="/account">
                                {session.user.realName || session.user.username}
                            </Link>
                            <button className="nav-link" onClick={() => { void handleLogout(); }} disabled={loggingOut}>{t('nav.logout')}</button>
                        </>
                    ) : (
                        <>
                            <Link className="nav-link" href="/login">{t('nav.login')}</Link>
                            <Link className="nav-pill" href="/register">{t('nav.register')}</Link>
                        </>
                    )}
                </nav>
            </div>
            {logoutError && <p className="form-error" role="alert" style={{ margin: "0 auto", maxWidth: "1200px", padding: "0 1.5rem 0.75rem" }}>{logoutError}</p>}
        </header>
    );
}
