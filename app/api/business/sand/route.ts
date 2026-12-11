import type { NextRequest } from "next/server";
import { assertBusinessOrigin, businessErrorResponse, businessJson, readBusinessJson, requireBusiness } from "@/lib/business";
import { decryptBusinessSecret, encryptBusinessSecret } from "@/lib/businessSecrets";
import { batchFile, isBatchId, SAND_BATCH_URL } from "@/lib/sandBatch";
import { businessPromptReviewPolicy } from "@/lib/promptSafety";
import { savePromptAttempt, settleSandAttempt } from "@/lib/businessPromptReview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookie = "tbw_sand_key";
const scope = { path: "/api/business/sand", httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production" };

async function handle(req: NextRequest) {
  let investigationId: string | undefined;
  try {
    if (req.method !== "GET") assertBusinessOrigin(req);
    const auth = await requireBusiness(req);
    if ("error" in auth) return auth.error;
    const { user, account } = auth;
    if (req.method === "DELETE") {
      const response = businessJson({ configured: false });
      response.cookies.set(cookie, "", { ...scope, maxAge: 0 });
      return response;
    }
    if (req.method === "PUT") {
      const { apiKey } = await readBusinessJson(req);
      if (typeof apiKey !== "string" || !/^[!-~]{1,384}$/.test(apiKey)) return businessJson({ code: "invalid_key" }, 400);
      const envelope = encryptBusinessSecret(apiKey, user.id, account.id, "batch", "sand");
      const response = businessJson({ configured: true });
      response.cookies.set(cookie, Buffer.from(JSON.stringify(envelope)).toString("base64url"), { ...scope, maxAge: 30 * 86400 });
      return response;
    }
    const packed = req.cookies.get(cookie)?.value;
    let key = "";
    if (packed) {
      try {
        key = decryptBusinessSecret(JSON.parse(Buffer.from(packed, "base64url").toString("utf8")), user.id, account.id, "batch", "sand");
      } catch { /* Another account's or expired credential must be re-entered. */ }
    }
    const id = req.nextUrl.searchParams.get("id");
    if (req.method === "GET" && id === null) return businessJson({ configured: Boolean(key) });
    if (!key) {
      if (req.method === "POST") {
        // Preserve the existing 401 verdict. Only a business submission with prompt text is an investigation event.
        const input = await readBusinessJson(req, 65_536).catch(() => null);
        if (typeof input?.draft === "string" && input.draft.trim()) investigationId = await savePromptAttempt({
          accountId: account.id, userId: user.id, source: "sand", requestId: input.attempt, model: "magi-2",
          prompt: input.draft, status: "blocked", reason: "invalid_key",
        });
      }
      return businessJson({ code: "invalid_key", requestId: investigationId }, 401);
    }
    const headers = new Headers({ Authorization: `Bearer ${key}` });
    let url = SAND_BATCH_URL;
    let form: FormData | undefined;
    const download = req.method === "GET" && req.nextUrl.searchParams.has("result");
    if (req.method === "POST") {
      const { draft, attempt } = await readBusinessJson(req, 65_536);
      form = batchFile(draft) ?? undefined;
      const invalid = typeof attempt !== "string" || !/^[0-9a-f-]{36}$/i.test(attempt) || !form;
      const credential = typeof draft === "string" && ((key.length >= 8 && draft.includes(key)) || /\b(?:sk|csk)-[A-Za-z0-9_-]{16,}/i.test(draft));
      const policies = !invalid && !credential && typeof draft === "string"
        ? draft.split(/\r?\n/).map(line => businessPromptReviewPolicy(line, undefined, false)) : [];
      const blocked = policies.find(policy => policy.blocked);
      const risk = blocked?.category ?? policies.find(policy => policy.category)?.category;
      const reason = invalid ? "invalid_batch" : credential ? "credential_in_prompt" : blocked ? "prompt_blocked" : undefined;
      if (typeof draft === "string" && draft.trim()) investigationId = await savePromptAttempt({
        accountId: account.id, userId: user.id, source: "sand", requestId: attempt, model: "magi-2",
        prompt: draft, status: reason ? "blocked" : "submitted", reason, risk, credential,
      });
      if (invalid || reason) return businessJson({ code: invalid ? "invalid_batch" : "prompt_blocked", requestId: investigationId }, 400);
      headers.set("Idempotency-Key", attempt);
    } else {
      if (!isBatchId(id)) return businessJson({ code: "invalid_batch" }, 400);
      url += `/${id}${download ? "/result" : ""}`;
    }
    const upstream = await fetch(url, { method: req.method, headers, body: form, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(45_000) });
    if (!upstream.ok) {
      const detail = await upstream.json().catch(() => null);
      const code = detail?.code ?? detail?.error?.code;
      const safeCode = typeof code === "string" && /^[a-z0-9_]{1,64}$/.test(code) ? code : "upstream_error";
      await settleSandAttempt(investigationId, "failed", safeCode);
      return businessJson({ code: safeCode }, upstream.status);
    }
    if (download) return new Response(upstream.body, { headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="sand-${id}.jsonl"`, "X-Content-Type-Options": "nosniff",
    } });
    const data = await upstream.json();
    if (!isBatchId(data.id) || (id && data.id !== id) || !["running", "finished"].includes(data.status)) {
      await settleSandAttempt(investigationId, "unknown", "invalid_response");
      return businessJson({ code: "invalid_response" }, 502);
    }
    await settleSandAttempt(investigationId, "accepted", undefined, data.id);
    return businessJson({ id: data.id, status: data.status, progress: data.progress, finishReason: data.finishReason, pause: data.pause?.reason }, upstream.status);
  } catch (error) {
    await settleSandAttempt(investigationId, "unknown", "outcome_unknown");
    return businessErrorResponse(req, error);
  }
}

export { handle as GET, handle as PUT, handle as POST, handle as DELETE };
