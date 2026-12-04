import { NextRequest, NextResponse } from "next/server";
import { sql, type UserRow } from "@/lib/db";
import { newToken, verifyPassword } from "@/lib/auth";
import { authLimit, limitRequest } from "@/lib/rateLimit";
import { authDestination } from "@/lib/authDestination";
import { sendVerifyEmail } from "@/lib/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Reauthenticate before sending mail, without creating a session. */
export async function POST(req: NextRequest) {
  const limited = await authLimit(req);
  if (limited) return limited;
  try {
    const { email, password, next } = await req.json();
    const mail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!mail || mail.length > 254 || typeof password !== "string" || password.length > 256) {
      return reply({ error: { code: "bad_credentials" } }, 401);
    }
    if (!(await limitRequest("login:" + mail, 10, 900))) {
      return reply({ error: { code: "too_many_attempts" } }, 429);
    }
    const { rows } = await sql<UserRow>`select * from users where email = ${mail} limit 1`;
    const user = rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return reply({ error: { code: "bad_credentials" } }, 401);
    }
    if (user.status !== "active") return reply({ error: { code: "banned" } }, 403);
    if (user.email_verified) return reply({ ok: true, alreadyVerified: true });
    if (!(await limitRequest("verify-resend:" + mail, 1, 60)) ||
        !(await limitRequest("verify-resend-hour:" + mail, 5, 3600))) {
      return reply({ error: { code: "resend_limited" } }, 429);
    }

    // Preserve a still-valid link so an older message cannot become invalid
    // simply because the user requested another copy.
    const candidate = newToken(24);
    const reserved = await sql<{ verify_token: string }>`
      update users
      set verify_token = case when verify_token is not null and verify_expires > now()
            then verify_token else ${candidate} end,
          verify_expires = now() + interval '1 hour'
      where id = ${user.id} and not email_verified and status = 'active'
      returning verify_token
    `;
    if (!reserved.rows[0]) return reply({ ok: true, alreadyVerified: true });
    const link = new URL("/verify", req.url);
    link.searchParams.set("token", reserved.rows[0].verify_token);
    link.searchParams.set("next", authDestination(next, "/account"));
    const delivery = await sendVerifyEmail(mail, link.toString());
    if (!delivery.sent) {
      console.warn("verification resend", { result: "delivery_unavailable" });
      return reply({ error: { code: "mail_unavailable" } }, 503);
    }
    console.info("verification resend", { result: "sent" });
    return reply({ ok: true });
  } catch {
    console.error("verification resend", { result: "failed" });
    return reply({ error: { code: "mail_unavailable" } }, 503);
  }
}
