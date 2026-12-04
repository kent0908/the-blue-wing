"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell, Field, SubmitButton } from "@/components/AuthUI";
import { useT } from "@/lib/i18n/client";
import { authDestination } from "@/lib/authDestination";

function LoginInner() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const next = authDestination(params.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setUnverified(false);
    setResendNotice("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUnverified(json?.error?.code === "email_unverified");
        setError(
          json?.error?.code === "email_unverified"
            ? t.auth.unverified
            : json?.error?.message || t.auth.loginFailed
        );
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError(t.auth.network);
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    if (resending || busy) return;
    setResending(true);
    setResendNotice("");
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, next }),
        signal: AbortSignal.timeout(30_000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        setResendNotice(result?.error?.code === "resend_limited" ? t.auth.resendLimited :
          result?.error?.code === "bad_credentials" ? t.auth.resendCredentials : t.auth.resendFailed);
        return;
      }
      setResendNotice(result?.alreadyVerified ? t.auth.alreadyVerified : t.auth.resendSent);
      if (result?.alreadyVerified) setUnverified(false);
    } catch {
      setResendNotice(t.auth.network);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title={t.auth.loginTitle}
      foot={<>{t.auth.noAccount}<Link href={`/register?next=${encodeURIComponent(next)}`} className="text-[#8ab8ed] hover:underline">{t.auth.register}</Link></>}
    >
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email" type="email" value={email} onChange={value => { setEmail(value); setUnverified(false); setResendNotice(""); }} autoFocus />
        <Field label={t.auth.password} type="password" value={password} onChange={setPassword} />
        <div className="text-right">
          <Link href="/forgot-password" className="text-[12px] text-[#8a8a8a] hover:text-white">{t.auth.forgot}</Link>
        </div>
        {error && <p role="alert" className="text-[12.5px] leading-relaxed text-[#ff9b9b]">{error}</p>}
        {unverified && <button type="button" disabled={busy || resending || !password}
          onClick={() => void resendVerification()}
          className="min-h-11 w-full rounded-lg border border-[#556477] px-3 py-2 text-[13px] text-[#b8d5f5] disabled:opacity-50">
          {resending ? t.auth.resending : t.auth.resendVerify}
        </button>}
        {resendNotice && <p role="status" className="text-[13px] leading-relaxed text-[#c9d5e5]">{resendNotice}</p>}
        <SubmitButton busy={busy} disabled={!email || !password || resending}>{t.auth.login}</SubmitButton>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthShell title="">{null}</AuthShell>}>
      <LoginInner />
    </Suspense>
  );
}
