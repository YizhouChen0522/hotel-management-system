"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { useLocale } from "@/i18n/LocaleProvider";
export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const { session, ready } = useAuth(); const router = useRouter();
  const { t } = useLocale();
  useEffect(() => { if (ready && !session) router.replace(`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`); }, [ready, session, router]);
  if (!ready || !session) return <main className="center-state">{t('account.verifying')}</main>;
  return <>{children}</>;
}
