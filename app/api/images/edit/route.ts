import { validateGeneration } from "@/lib/generationValidation";
import { paidCall, refundCharge, settleRetailReceipt } from "@/lib/creditTransactions";
import { NextRequest, NextResponse } from "next/server";
import { createImageEdit, SirayaApiError } from "@/lib/siraya";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/apiauth";
import { getBalance, creditCost } from "@/lib/credits";
import { persistGeneratedMedia } from "@/lib/mediaStore";
import { recordGeneration } from "@/lib/generations";
import { sniffImageMimeFromBase64 } from "@/lib/imageMime";
import { normalizeReferenceDataUrlDetailed, resizeMaskDataUrl } from "@/lib/referenceImage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// The 圖層編輯 tool is fixed to this one model for now (see the ask that
// prompted it) — real, verified live against SIRAYA on 2026-09-06: both a
// plain edit and a masked edit against /v1/images/edits returned a real
// generated image. Not configurable client-side (yet) since nothing else
// in the live catalogue has been checked against this endpoint the same
// way — see lib/siraya.ts's ImageEditRequest comment.
const EDIT_MODEL = "Dola-Seedream-5.0-pro";

/**
 * POST /api/images/edit — a genuinely different SIRAYA endpoint from
 * /api/images (which proxies /images/generations): this proxies
 * /images/edits, which takes the source image(s) plus an optional mask
 * (transparent/white marks the region to change) and edits in place instead
 * of generating fresh from a prompt. Body: { prompt, image: dataUrl, mask?:
 * dataUrl }. Both image and mask travel as base64 data URLs straight from
 * the browser's own canvas — no asset-library/public-hosting step needed,
 * unlike the video-reference flow (this is a single reasonably-sized image,
 * not a multi-MB clip).
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await req.json();
    const withModel = { ...body, model: EDIT_MODEL };
    validateGeneration(withModel, "imageEdit");

    const source=await normalizeReferenceDataUrlDetailed(String(body.image));
    const retail={references:1,imageCount:1};
    const cost = await creditCost({kind:"image",model:EDIT_MODEL,...retail});
    const balance = await getBalance(user.id);
    const confirmedCredits=req.headers.get("x-blue-wing-expected-credits");
    if(confirmedCredits!==null&&(!/^\d+$/.test(confirmedCredits)||Number(confirmedCredits)!==cost)){
      return NextResponse.json({error:{message:"點數已變更，請重新預覽並確認",code:"stale_quote"}},{status:409});
    }
    if (balance < cost) {
      return NextResponse.json(
        {
          error: {
            message: `點數不足：這次需要 ${cost} 點，你目前有 ${balance} 點。到「帳號」頁升級方案或請管理員加點。`,
            code: "insufficient_credits",
          },
          needCredits: true,
          cost,
          balance,
        },
        { status: 402 }
      );
    }

    // Size-normalise the source (see lib/referenceImage.ts) BEFORE charging,
    // and keep the mask pinned to the source's final dimensions — /images/edits
    // needs them to match, so a resized source with an untouched mask would
    // fail (or worse, paint the wrong region).
    const mask = body.mask ? (source.changed && source.width && source.height ? await resizeMaskDataUrl(String(body.mask), source.width, source.height) : String(body.mask)) : undefined;

    const startedAt = Date.now();
    const { result: json, chargeId } = await paidCall(user.id, cost, "image", EDIT_MODEL, () =>
      createImageEdit({
        model: EDIT_MODEL,
        prompt: String(body.prompt),
        image_urls: [source.value],
        mask_url: mask,
        // Not client-configurable here (this tool has no advanced-settings
        // panel) — always off, matching the "no watermark by default"
        // behaviour everywhere else. Found missing entirely in a real bug
        // hunt (2026-09-06): every real edit through this route came back
        // with a visible "AI generated" badge. A top-level `watermark`
        // field (like /images/generations uses) does nothing at all for
        // this endpoint — verified live; `extra_body.watermark` is what
        // actually works here — see ImageEditRequest's comment.
        extra_body: { watermark: false },
      }), {retail}
    );

    try {
      const first = Array.isArray(json?.data) ? json.data[0] : null;
      const rawUrl = typeof first?.url === "string" && first.url.trim()
        ? first.url.trim()
        : typeof first?.b64_json === "string" && first.b64_json.trim()
          ? `data:${sniffImageMimeFromBase64(first.b64_json)};base64,${first.b64_json}`
          : null;
      if (!rawUrl) throw new SirayaApiError(502, "編輯失敗，沒有取得結果圖片");
      let outputSize:string|undefined;
      const url=await persistGeneratedMedia(rawUrl,{userId:user.id,kind:"image",imageDimensions:(w,h)=>{outputSize=w+"x"+h;}});
      await recordGeneration(user.id, { kind: "image", model: EDIT_MODEL, prompt: String(body.prompt), url, durationMs: Date.now() - startedAt });
      const settled=await settleRetailReceipt(user.id,chargeId,json,1,outputSize);
      return NextResponse.json({ url, reservedCredits:cost,billingStatus:settled.credits===null?"pending":"settled",creditsSpent:settled.credits, creditsBalance: await getBalance(user.id) });
    } catch (err) {
      await refundCharge(user.id, chargeId);
      throw err;
    }
  } catch (err) {
    return errorResponse(err);
  }
}
