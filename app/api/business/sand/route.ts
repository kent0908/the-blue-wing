import type { NextRequest } from "next/server";
import { assertBusinessOrigin, businessErrorResponse, businessJson, readBusinessJson, requireBusiness } from "@/lib/business";
import { decryptBusinessSecret, encryptBusinessSecret } from "@/lib/businessSecrets";
import { batchFile, isBatchId, SAND_BATCH_URL } from "@/lib/sandBatch";
import { checkPromptSafety } from "@/lib/promptSafety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookie = "tbw_sand_key";
const scope = { path: "/api/business/sand", httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production" };

async function handle(req: NextRequest) {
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
    if (!key) return businessJson({ code: "invalid_key" }, 401);
    const headers = new Headers({ Authorization: `Bearer ${key}` });
    let url = SAND_BATCH_URL;
    let form: FormData | undefined;
    const download = req.method === "GET" && req.nextUrl.searchParams.has("result");
    if (req.method === "POST") {
      const { draft, attempt } = await readBusinessJson(req, 65_536);
      if (typeof attempt !== "string" || !/^[0-9a-f-]{36}$/i.test(attempt)) return businessJson({ code: "invalid_batch" }, 400);
      form = batchFile(draft) ?? undefined;
      if (!form) return businessJson({ code: "invalid_batch" }, 400);
      if (typeof draft === "string" && ((key.length >= 8 && draft.includes(key)) || /\b(?:sk|csk)-[A-Za-z0-9_-]{16,}/i.test(draft) || draft.split(/\r?\n/).some(line => !checkPromptSafety(line).allowed))) {
        return businessJson({ code: "prompt_blocked" }, 400);
      }
      headers.set("Idempotency-Key", attempt);
    } else {
      if (!isBatchId(id)) return businessJson({ code: "invalid_batch" }, 400);
      url += `/${id}${download ? "/result" : ""}`;
    }
    const upstream = await fetch(url, { method: req.method, headers, body: form, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(45_000) });
    if (!upstream.ok) {
      const detail = await upstream.json().catch(() => null);
      const code = detail?.code ?? detail?.error?.code;
      return businessJson({ code: typeof code === "string" && /^[a-z0-9_]{1,64}$/.test(code) ? code : "upstream_error" }, upstream.status);
    }
    if (download) return new Response(upstream.body, { headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="sand-${id}.jsonl"`, "X-Content-Type-Options": "nosniff",
    } });
    const data = await upstream.json();
    if (!isBatchId(data.id) || (id && data.id !== id) || !["running", "finished"].includes(data.status)) return businessJson({ code: "invalid_response" }, 502);
    return businessJson({ id: data.id, status: data.status, progress: data.progress, finishReason: data.finishReason, pause: data.pause?.reason }, upstream.status);
  } catch (error) {
    return businessErrorResponse(req, error);
  }
}

export { handle as GET, handle as PUT, handle as POST, handle as DELETE };
