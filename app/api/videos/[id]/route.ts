import { recordProviderReceipt } from "@/lib/crm";
import { NextRequest, NextResponse } from "next/server";
import { raiseAlert } from "@/lib/alerts";
import { studioVideo } from "@/lib/studioVideo";
import { getVideoStatus, getStudioVideoContent, SirayaApiError } from "@/lib/siraya";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/apiauth";
import { sql } from "@/lib/db";
import { refundCharge, settleRetailReceipt } from "@/lib/creditTransactions";
import { recordGeneration } from "@/lib/generations";
import { persistGeneratedMedia, storeStudioVideo } from "@/lib/mediaStore";
import { getOwnedDraftForJob, publicDraft, saveDraftReceipt } from "@/lib/seedanceDraft";
import { SEEDANCE_DRAFT_MODEL } from "@/lib/seedanceDraftRules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/videos/{id}
 * Proxies GET https://llm.siraya.ai/v1/videos/{video_id} for async polling.
 * If the job has failed, refund the credits that were charged at submission
 * (once — guarded by a `video_refund` ledger row keyed to the same job id).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const { id } = await ctx.params;
    // Sanity-cap the length, but generously: verified live that a real
    // Seedance r2v (video-reference) job id can run 300+ characters — the
    // security review's original 200-char cap rejected those as "invalid"
    // outright, breaking polling for exactly the video-reference feature
    // added in this same session. Character set is still tight (opaque
    // token, no reason it'd ever need anything else).
    if (!/^[a-zA-Z0-9_-]{1,2000}$/.test(id)) {
      return NextResponse.json({ error: { message: "無效的任務編號" } }, { status: 400 });
    }
    const { rows: owned } = await sql`
      select id, retail_meter->'tariff'->>'id' as model from credit_ledger
      where user_id = ${user.id} and reason = 'video' and ref = ${id} and delta < 0
      limit 1
    `;
    if (!owned.length) {
      return NextResponse.json({ error: { message: "找不到任務" } }, { status: 404 });
    }
    const linkedDraft = await getOwnedDraftForJob(user.id, id);
    // Owned, durable results must survive the provider's job/URL expiry.
    const { rows: saved } = await sql<{ url: string | null }>`
      select url from generations where user_id = ${user.id} and ref = ${id} and kind = 'video' limit 1
    `;
    const durableDraftUrl = linkedDraft?.job_id === id ? linkedDraft.url : linkedDraft?.final_url;
    const savedUrl = saved[0]?.url || durableDraftUrl;
    const draftNeedsReceipt = linkedDraft && (linkedDraft.job_id === id
      ? linkedDraft.status !== "completed" || !linkedDraft.upstream_task_id
      : linkedDraft.final_status !== "completed");
    if (savedUrl?.startsWith(`/api/media/generations/${user.id}/`) && !draftNeedsReceipt) {
      return NextResponse.json({ id, status: "completed", url: savedUrl, ...(linkedDraft ? { draft: await publicDraft(linkedDraft) } : {}) });
    }
    const json = await getVideoStatus(id);
    if (["completed", "failed", "succeeded"].includes(String(json?.status))) await recordProviderReceipt(user.id, String(owned[0].id), json);
    let rawUrl = json?.output_url ?? json?.data?.[0]?.url ?? null;
    let status = json?.status ?? (rawUrl ? "completed" : "processing");
    if (status === "succeeded") status = "completed";
    // Only the owner of this charge can retrieve its private content. Never send
    // a token to a URL from the browser or from the provider's JSON response.
    if (status === "completed" && studioVideo(owned[0].model) &&
        (!rawUrl || rawUrl === `https://llm.siraya.ai/v1/videos/${id}/content`)) {
      try { rawUrl = await storeStudioVideo(await getStudioVideoContent(id), user.id); }
      catch (err) {
        // A transient fetch or storage outage is not a failed generation.
        if (!(err instanceof SirayaApiError) || ![404,410].includes(err.status)) throw err;
        rawUrl = null;
      }
    }
    let url = rawUrl;

    // Real case (ledger #520, 2026-09-14, Veo 3.1 4K): SIRAYA reported
    // status "completed" with NO output_url/data at all (Google's response
    // carried only raiMediaFilteredCount) — the clip was filtered or lost
    // upstream. Left as "completed" the client polls until its own timeout
    // and the charge is never refunded. Treat it as a failure so the refund
    // path below runs (and its alert fires) and the user sees a real error.
    if (status === "completed" && !rawUrl) status = "failed";
    const draftMismatch = linkedDraft?.final_job_id === id && status === "completed" && json?.vendor_data?.draft_task_id !== linkedDraft.upstream_task_id;
    if (draftMismatch) status = "failed";

    const settlement=status==="completed" && rawUrl ? await settleRetailReceipt(user.id,String(owned[0].id),json) : null;
    if (status === "completed" && rawUrl) {
      // Re-host to our own storage first — this is a signed upstream URL
      // that expires (~24h); recording it as-is would leave the video
      // playable for a day and then permanently broken in 生成紀錄. Only
      // persist once (recordGeneration's own dedupe-on-ref means a second
      // poll after this would otherwise just re-upload the same video again).
      const { rows: already } = await sql<{ url: string | null }>`
        select url from generations where user_id = ${user.id} and ref = ${id} limit 1
      `;
      if (already[0]?.url) {
        url = already[0].url;
      } else {
        url = rawUrl.startsWith(`/api/media/generations/${user.id}/`) ? rawUrl : await persistGeneratedMedia(rawUrl, { userId: user.id, kind: "video" });
      }

      // The submit route only knows the url for synchronous providers; async
      // jobs are recorded here instead, the first time a poll sees "completed"
      // (recordGeneration dedupes on ref, so repeat polls are harmless).
      const model = linkedDraft ? SEEDANCE_DRAFT_MODEL : owned[0].model ?? req.nextUrl.searchParams.get("model");
      const prompt = linkedDraft ? linkedDraft.prompt : req.nextUrl.searchParams.get("prompt");
      if (model && prompt) {
        // elapsed = from the moment the job was charged (its ledger row) to now
        const charged = await sql<{ created_at: string }>`select created_at from credit_ledger where user_id = ${user.id} and ref = ${id} and delta < 0 order by created_at asc limit 1`;
        const durationMs = charged.rows[0] ? Math.max(0, Date.now() - new Date(charged.rows[0].created_at).getTime()) : null;
        await recordGeneration(user.id, { kind: "video", model, prompt, url, ref: id, durationMs });
      }
    }

    if (status === "failed") {
      void raiseAlert({ key: `video_failed:${req.nextUrl.searchParams.get("model") ?? "unknown"}`, title: "影片任務回報失敗", detail: `模型 ${req.nextUrl.searchParams.get("model") ?? "未知"}，任務 ${id.slice(0, 24)}…，點數已退還`, cooldownMinutes: 30, level: "warn" });
      const { rows } = await sql`select id from credit_ledger where user_id=${user.id} and reason='video' and ref=${id} and delta<0 limit 1`;
      if(rows[0]) await refundCharge(user.id,String(rows[0].id));
      url = null;
    }
    if (linkedDraft) await saveDraftReceipt(user.id, id, json, ["completed", "failed"].includes(status) ? status : "processing", url);
    const updatedDraft = linkedDraft ? await getOwnedDraftForJob(user.id, id) : null;
    return NextResponse.json({ id, status, url, ...(settlement?.metered ? {creditsSpent:settlement.credits,billingStatus:settlement.credits===null?"pending":"settled"}:{}),
      ...(updatedDraft ? { draft: await publicDraft(updatedDraft), ...(draftMismatch ? { error: { code: "draft_final_mismatch", message: "正式影片與草稿來源不符，點數已返還" } } : {}) } : { raw: json }),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

