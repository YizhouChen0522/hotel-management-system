"use client";
import { useTranslations } from 'next-intl';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";

export function AuthGate({ label, target = '/booking', className = 'button-primary' }: {
  label?: string;
  target?: string;
  className?: string;
}) {
  const { session } = useAuth();
  const t = useTranslations('common');
  const current = usePathname();
  const href = session ? target : `/login?returnTo=${encodeURIComponent(target || current)}`;
  return <Link className={className} href={href}>{label || t('home.cta')}</Link>;
}
