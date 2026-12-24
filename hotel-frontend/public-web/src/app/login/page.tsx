"use client";
import { useTranslations } from 'next-intl';
import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { safeReturnTo, useAuth } from "@/features/auth/AuthProvider";
import { LocaleSwitcher } from "@/i18n/LocaleSwitcher";

function LoginForm() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const { login } = useAuth(); const router = useRouter(); const params = useSearchParams();
  const t = useTranslations('common');
  const returnTo = safeReturnTo(params.get("returnTo"));
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await login(email, password); router.replace(returnTo); }
    catch { setError(t('auth.loginFailed')); }
    finally { setBusy(false); }
  }
  return <form className="auth-card" onSubmit={submit}><LocaleSwitcher /><p className="eyebrow">{t('auth.welcomeBack')}</p><h1>{t('auth.loginTitle')}</h1><label>{t('auth.email')}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}/></label><label>{t('auth.password')}<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}/></label>{error && <p className="form-error">{error}</p>}<button className="button-primary" disabled={busy}>{busy ? t('auth.loggingIn') : t('auth.login')}</button><p>{t('auth.noAccount')} <Link href={`/register?returnTo=${encodeURIComponent(returnTo)}`}>{t('nav.register')}</Link></p></form>;
}
export default function LoginPage() { return <main className="auth-page"><Suspense fallback={<div className="auth-card">…</div>}><LoginForm /></Suspense></main>; }
