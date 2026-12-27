"use client";
import { useTranslations } from 'next-intl';
import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { safeReturnTo, useAuth } from "@/features/auth/AuthProvider";
import { LocaleSwitcher } from "@/i18n/LocaleSwitcher";
import { useLocale as useIntlLocale } from 'next-intl';
import { parseLocale } from '@/i18n/locale';
import { customerError } from "@/i18n/errors";

function RegisterForm() {
  const [form, setForm] = useState({ username: "", password: "", realName: "", phone: "", email: "" });
  const [errorCause, setErrorCause] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const { register } = useAuth(); const router = useRouter(); const params = useSearchParams();
  const locale = parseLocale(useIntlLocale());
  const t = useTranslations('common');
  const returnTo = safeReturnTo(params.get("returnTo"));
  const error = errorCause ? customerError(errorCause, locale, t('auth.registerFailed')) : "";
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setErrorCause(null);
    try { await register(form); router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`); }
    catch (reason) { setErrorCause(reason); }
    finally { setBusy(false); }
  }
  const labels = { username: t('auth.username'), realName: t('auth.realName'), email: t('auth.email'), phone: t('auth.phone'), password: t('auth.password') };
  return <form className="auth-card" onSubmit={submit}><p className="eyebrow"><Link href="/">{t('nav.backHome')}</Link></p><LocaleSwitcher /><p className="eyebrow">{t('auth.beginStay')}</p><h1>{t('auth.registerTitle')}</h1>{(Object.keys(labels) as (keyof typeof labels)[]).map((key) => <label key={key}>{labels[key]}<input required={key !== "phone"} type={key === "password" ? "password" : key === "email" ? "email" : "text"} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}/></label>)}{error && <p className="form-error">{error}</p>}<button className="button-primary" disabled={busy}>{busy ? t('auth.registering') : t('nav.register')}</button><p>{t('auth.hasAccount')} <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`}>{t('nav.login')}</Link></p></form>;
}
function RegisterFallback() {
  const t = useTranslations('common');
  return <div className="auth-card">{t('auth.preparingRegistration')}</div>;
}

export default function RegisterPage() { return <main className="auth-page"><Suspense fallback={<RegisterFallback />}><RegisterForm /></Suspense></main>; }
