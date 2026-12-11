import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { BusinessError } from "./businessTypes";
import { checkPromptSafety, type PromptSafetyCategory } from "./promptSafety";

const secret = /\b(?:sk|csk)-[a-z0-9_-]{16,}/i;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type Attempt = {
  accountId: string; userId: number; source: "siraya" | "sand"; requestId: unknown;
  model: unknown; prompt: string; negative?: string; status: string; reason?: string; risk?: PromptSafetyCategory | null; credential?: boolean;
};

// Investigation records do not change the submit verdict. Never log request bodies on write failures.
export async function savePromptAttempt(a: Attempt): Promise<string | undefined> {
  const id = randomUUID();
  const hide = a.credential || secret.test(a.prompt) || secret.test(a.negative ?? "");
  try {
    await sql.query(
      "insert into business_prompt_attempts(id,account_id,user_id,source,client_request_id,model,prompt,negative_prompt,status,reason,risk_category) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
      [id,a.accountId,a.userId,a.source,typeof a.requestId === "string" && uuid.test(a.requestId) ? a.requestId : null,
        typeof a.model === "string" && /^[a-z0-9._:-]{1,150}$/i.test(a.model) && !secret.test(a.model) ? a.model : null,
        hide ? null : a.prompt, hide ? null : a.negative ?? null, a.status, hide ? "credential_in_prompt" : a.reason ?? null, hide ? null : a.risk ?? null]);
    return id;
  } catch { console.error("Business prompt investigation record unavailable"); }
}

export async function recordRejectedSubmission(accountId: string, userId: number, body: Record<string, unknown>, code: string) {
  const p = body.parameters;
  if (!p || typeof p !== "object" || Array.isArray(p)) return;
  const { model, prompt, negative_prompt } = p as Record<string, unknown>;
  if (typeof prompt !== "string" || !prompt.trim()) return;
  const negative = typeof negative_prompt === "string" ? negative_prompt : undefined;
  const risk = checkPromptSafety(prompt, negative);
  return savePromptAttempt({ accountId, userId, source: "siraya", model, requestId: body.clientRequestId,
    prompt, negative, status: "blocked", reason: code, risk: risk.allowed ? null : risk.category });
}

export async function settleSandAttempt(id: string | undefined, status: string, reason?: string, providerId?: string) {
  if (!id) return;
  try {
    await sql.query("update business_prompt_attempts set status=$2,reason=$3,provider_id=$4 where id=$1 and source='sand'",
      [id,status,reason ?? null,providerId ?? null]);
  } catch { console.error("Business batch investigation receipt unavailable"); }
}

const reviewer = "select 1 from business_prompt_reviewers r join users u on u.id=r.user_id where r.user_id=$1 and u.role='admin' and u.email_verified and u.status='active'";
export async function canReviewOriginal(userId: number) {
  return (await sql.query(reviewer,[userId])).rows.length > 0;
}

// Metadata projection deliberately omits both prompt fields and provider response bodies.
const metadata = `select g.id,g.account_id,g.user_id,'generation' as origin,'siraya' as source,g.model,g.created_at,g.status,
  g.error_code as reason,g.risk_category,g.client_request_id::text as request_id,g.provider_request_id as receipt,g.provider_task_id as task,g.provider_request_ids as receipts
  from business_generations g
  union all
  select e.id,e.account_id,e.user_id,'attempt',e.source,e.model,e.created_at,e.status,e.reason,e.risk_category,e.client_request_id,e.provider_id,null,'{}'::text[]
  from business_prompt_attempts e`;
export async function searchPromptRecords(account: string, request: string, risks: boolean, offset: number) {
  const result = await sql.query(`select e.id,e.origin,e.source,e.model,e.created_at,e.status,e.reason,e.risk_category,e.request_id,e.receipt,e.task,e.receipts,
    e.account_id,e.user_id,u.email,a.company_name
    from (${metadata}) e join users u on u.id=e.user_id join business_accounts a on a.id=e.account_id
    where ($1='' or e.account_id::text=$1 or e.user_id::text=$1 or strpos(lower(u.email),lower($1))>0 or strpos(lower(a.company_name),lower($1))>0)
    and ($2='' or e.id::text=$2 or e.request_id=$2 or e.receipt=$2 or e.task=$2 or $2=any(e.receipts))
    and (not $3::boolean or e.risk_category is not null or e.status='blocked' or e.reason in ('provider_content_policy','prompt_blocked','content_policy_violation','permission_denied','content_policy_error'))
    order by e.created_at desc,e.id desc,e.origin limit 41 offset $4`,[account,request,risks,offset]);
  return { records: result.rows.slice(0,40), more: result.rows.length > 40 };
}

export async function readPromptOriginal(userId: number, origin: string, id: string, purpose: string) {
  if (!uuid.test(id) || !["generation","attempt"].includes(origin)) throw new BusinessError("invalid_body",400);
  if (!await canReviewOriginal(userId)) throw new BusinessError("access_denied",403);
  const projection = origin === "generation"
    ? "select account_id,prompt,output#>>'{reuseInput,parameters,negative_prompt}' as negative from business_generations where id=$2"
    : "select account_id,prompt,negative_prompt as negative from business_prompt_attempts where id=$2";
  // One statement: return private text only when the access record is written with a current grant.
  const result = await sql.query(`with target as (${projection}), logged as (
    insert into business_audit_events(account_id,actor_user_id,action,details)
    select account_id,$1,'prompt_original_read',jsonb_build_object('record',$2::text,'origin',$3::text,'purpose',$4::text)
    from target where exists (${reviewer}) returning account_id
  ) select t.prompt,t.negative from target t join logged l using(account_id)`,[userId,id,origin,purpose]);
  if (!result.rows.length) throw new BusinessError("not_found",404);
  return result.rows[0];
}
