"use client";
import { useTranslations } from 'next-intl';
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { LocaleSwitcher } from "@/i18n/LocaleSwitcher";
export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const { session, ready } = useAuth(); const router = useRouter();
  const t = useTranslations('common');
  useEffect(() => { if (ready && !session) router.replace(`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`); }, [ready, session, router]);
  if (!ready || !session) return <main className="center-state">{t('account.verifying')}</main>;
  return <>
    <div className="customer-language-switch"><LocaleSwitcher /></div>
    {children}
  </>;
}
