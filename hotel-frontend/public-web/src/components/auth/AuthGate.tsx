"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { useLocale } from "@/i18n/LocaleProvider";

export function AuthGate({ label, target = '/booking', className = 'button-primary' }: {
  label?: string;
  target?: string;
  className?: string;
}) {
  const { session } = useAuth();
  const { t } = useLocale();
  const current = usePathname();
  const href = session ? target : `/login?returnTo=${encodeURIComponent(target || current)}`;
  return <Link className={className} href={href}>{label || t('home.cta')}</Link>;
}
