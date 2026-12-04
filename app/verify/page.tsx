"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/AuthUI";
import { useT } from "@/lib/i18n/client";
import { authDestination } from "@/lib/authDestination";

function VerifyInner() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const next = authDestination(params.get("next"), "/account");
  const [state, setState] = useState<"working" | "ok" | "error">(token ? "working" : "error");
  const [message, setMessage] = useState(token ? t.auth.verifying : t.auth.missingVerify);
  const activeToken = useRef<string | null>(null);
  const verification = useRef<{ token: string; request: Promise<{ ok: boolean; code?: string }> } | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!token) return;
    activeToken.current = token;
    if (!verification.current || verification.current.token !== token) {
      verification.current = {
        token,
        request: fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
          signal: AbortSignal.timeout(20_000),
        }).then(async res => {
          const json = await res.json().catch(() => null);
          return { ok: res.ok, code: json?.error?.code };
        }),
      };
    }
    let listening = true;
    let redirect: ReturnType<typeof setTimeout> | undefined;
    verification.current.request.then(result => {
      if (!listening || activeToken.current !== token) return;
      if (!result.ok) {
        setState("error");
        setMessage(result.code === "expired_token" ? t.auth.verifyExpired :
          result.code === "bad_token" ? t.auth.verifyInvalid : t.auth.verifyFailed);
        return;
      }
      setState("ok");
      setMessage(t.auth.verified);
      redirect = setTimeout(() => {
        router.push(next);
        router.refresh();
      }, 900);
    }).catch(() => {
      if (!listening || activeToken.current !== token) return;
      setState("error");
      setMessage(t.auth.networkDot);
    });
    return () => { listening = false; clearTimeout(redirect); };
  }, [token, router, t, next, retry]);

  return (
    <AuthShell
      title={t.auth.verifyTitle}
      foot={state === "error" ? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-[#8ab8ed] hover:underline">{t.auth.backLogin}</Link> : null}
    >
      <p role={state === "error" ? "alert" : "status"}
        className={[
          "text-[13px] leading-relaxed",
          state === "error" ? "text-[#ff9b9b]" : state === "ok" ? "text-[#7ff0cd]" : "text-[#c9c9c9]",
        ].join(" ")}
      >
        {message}
      </p>
      {state === "error" && token && <button type="button"
        className="mt-4 min-h-11 w-full rounded-lg border border-[#556477] px-3 py-2 text-[13px] text-[#b8d5f5]"
        onClick={() => {
          verification.current = null;
          setState("working");
          setMessage(t.auth.verifying);
          setRetry(value => value + 1);
        }}>{t.auth.retryVerify}</button>}
    </AuthShell>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<AuthShell title="">{null}</AuthShell>}>
      <VerifyInner />
    </Suspense>
  );
}
