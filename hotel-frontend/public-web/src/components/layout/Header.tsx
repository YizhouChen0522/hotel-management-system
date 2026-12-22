"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import type { PublicNavigation } from "@/types/cms";
import { AuthGate } from "@/components/auth/AuthGate";
import { useLocale } from "@/i18n/LocaleProvider";
import { LocaleSwitcher } from "@/i18n/LocaleSwitcher";

function href(i: PublicNavigation) {
    if (i.targetType === 'EXTERNAL_URL') return i.targetValue || '#';
    if (i.targetType === 'INTERNAL_PAGE') return i.targetValue === 'home' ? '/' : i.targetValue ? `/dynamic/${i.targetValue}` : '/';
    return i.targetType === 'BOOKING' ? '/booking' : '/account';
}

export function Header({
    navigation,
    hotelName,
}: {
    navigation: PublicNavigation[];
    hotelName?: string;
}) {
    const [open, setOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const { session, logout } = useAuth();
    const { t } = useLocale();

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
                    <small>STAY · DISCOVER · REMEMBER</small>
                </Link>

                <button
                    className="menu-toggle"
                    onClick={() => setOpen(!open)}
                    aria-label={t('nav.menu')}
                >
                    ☰
                </button>

                <nav className={open ? 'main-nav open' : 'main-nav'}>
                    <Link className="nav-link" href="/rooms">{t('nav.rooms')}</Link>
                    <Link className="nav-link" href="/hotel">{t('nav.hotel')}</Link>
                    <Link className="nav-link" href="/activities">{t('nav.activities')}</Link>
                    <Link className="nav-link" href="/promotions">{t('nav.promotions')}</Link>
                    <Link className="nav-link" href="/dynamic">{t('nav.dynamic')}</Link>

                    {navigation.map(i =>
                        i.targetType === 'BOOKING' || i.targetType === 'CUSTOMER_ACCOUNT' ? (
                            <AuthGate
                                key={i.label}
                                label={i.label}
                                target={href(i)}
                                className="nav-link"
                            />
                        ) : i.targetType === 'INTERNAL_PAGE' ? (
                            <Link className="nav-link" key={i.label} href={href(i)}>
                                {i.label}
                            </Link>
                        ) : (
                            <a
                                className="nav-link"
                                key={i.label}
                                href={href(i)}
                                target={i.openMode === 'NEW_TAB' ? '_blank' : undefined}
                            >
                                {i.label}
                            </a>
                        )
                    )}

                    <LocaleSwitcher />

                    {session ? (
                        <>
                            <Link className="nav-link" href="/bookings">{t('nav.bookings')}</Link>
                            <Link className="nav-link" href="/account">
                                {session.user.realName || session.user.username}
                            </Link>
                            <button className="nav-link" onClick={logout}>{t('nav.logout')}</button>
                        </>
                    ) : (
                        <>
                            <Link className="nav-link" href="/login">{t('nav.login')}</Link>
                            <Link className="nav-pill" href="/register">{t('nav.register')}</Link>
                        </>
                    )}
                </nav>
            </div>
        </header>
    );
}
