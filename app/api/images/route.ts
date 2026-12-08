import { resolveGenerationImage } from "@/lib/resolveGenerationImage";
import { normalizeReferenceDataUrl } from "@/lib/referenceImage";
import { LAYER_DECOMPOSITION_AVAILABLE, LAYER_DECOMPOSITION_UNAVAILABLE_REASON } from "@/lib/layerCapability";
import { MAX_LAYER_OUTPUTS, validateLayerInput, parseLayerResponse } from "@/lib/layerDecomposition";
import { saveLayerSet } from "@/lib/layerSets";
import { SirayaApiError } from "@/lib/siraya";
import { assertModelAccess } from "@/lib/companionGenerationAccess";
import { validateGeneration } from "@/lib/generationValidation";
import { paidCall, refundCharge, settleCharge, settleRetailReceipt } from "@/lib/creditTransactions";
import { NextRequest, NextResponse } from "next/server";
import { createImage, type ImageGenerationRequest } from "@/lib/siraya";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/apiauth";
import { getBalance, creditCost } from "@/lib/credits";
import { assetsToDataUrls } from "@/lib/assetData";
import { persistGeneratedMedia } from "@/lib/mediaStore";
import { MAX_REF_IMAGES } from "@/lib/imageModels";
import { recordGeneration } from "@/lib/generations";
import { applyWatermarkDefaults } from "@/lib/watermark";
import { sniffImageMimeFromBase64 } from "@/lib/imageMime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Vercel Hobby caps this at 60s; Pro honours up to 300s. Slow models
// (gpt-image-2.5-sunburst, gpt-image-2, gemini-3-pro-image) routinely need >60s and will only
// complete on Pro — on Hobby they time out and the client shows a hint.
export const maxDuration = 300;

/** Keys forwarded upstream — anything else in the body is ignored. */
const ALLOWED: (keyof ImageGenerationRequest)[] = [
  "model",
  "prompt",
  "n",
  "size",
  "quality",
  "style",
  "response_format",
  "negative_prompt",
  "seed",
  "background",
  "output_compression",
  "moderation",
  "watermark",
  "layer_decomposition",
  "output_format",
];

/**
 * POST /api/images
 * Proxies POST https://llm.siraya.ai/v1/images/generations
 * Normalises the response into { images: [{ url }] } — b64_json payloads are
 * converted to data URLs so the client can render either shape uniformly.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { user } = auth;

  try {
    const body = await req.json();
    if(body?.layer_decomposition === true && !LAYER_DECOMPOSITION_AVAILABLE) return NextResponse.json({error:{message:LAYER_DECOMPOSITION_UNAVAILABLE_REASON,code:"layer_metadata_unavailable"}},{status:503});
    assertModelAccess(req, body?.model);
    validateGeneration(body, "image");
    const isLayers = body.layer_decomposition === true;
    if (!body?.model || (!body?.prompt && !isLayers)) {
      return NextResponse.json(
        { error: { message: "`model` and `prompt` are required.", type: "invalid_request_error", code: 400 } },
        { status: 400 }
      );
    }

    const payload = {} as Record<string, unknown>;
    for (const key of ALLOWED) {
      if (body[key] !== undefined) payload[key] = body[key];
    }

    // reference image(s): can come from the user's own asset library
    // (assetIds — resolved to base64 data URLs here, since the blob store is
    // private) and/or plain URLs (智慧畫布 node-chaining: a prior node's own
    // generated-image output isn't in the asset library, so it can't go
    // through assetIds — SIRAYA's `image` field accepts a plain URL directly,
    // fetched upstream on SIRAYA's side, not ours). Both can be present at
    // once (e.g. one Load Image node plus a chained Image-generation node
    // fanned into the same input) — combine them into one array. SIRAYA
    // accepts an array — verified empirically with two distinct reference
    // images producing a result that combined both.
    const refs: string[] = [];
    if (Array.isArray(body.assetIds) && body.assetIds.length) {
      refs.push(...(await assetsToDataUrls(user.id, body.assetIds.map(Number), MAX_REF_IMAGES)));
    }
    if (typeof body.image === "string" && body.image.trim()) {
      refs.push(body.image.trim());
    } else if (Array.isArray(body.image)) {
      refs.push(...body.image.filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0).map((u: string) => u.trim()));
    }
    // Inline data URLs (a 3D導演台 screenshot, the layer editor's composite)
    // get their size fixed here too; asset-library refs were already
    // normalised inside assetsToDataUrls, so this is a no-op for those.
    const cappedRefs = await Promise.all(refs.slice(0, MAX_REF_IMAGES).map(async url => normalizeReferenceDataUrl(await resolveGenerationImage(user.id, url, req.nextUrl.origin))));
    if (cappedRefs.length === 1) payload.image = cappedRefs[0];
    else if (cappedRefs.length > 1) payload.image = cappedRefs;

    if(!payload.size && /seedream-5/i.test(String(body.model))) payload.size=isLayers?"2K":"2048x2048";
    const retail = {size: String(payload.size ?? ""), references:cappedRefs.length, imageCount:isLayers ? MAX_LAYER_OUTPUTS : Number(body.n)||1};
    const cost = await creditCost({kind:"image", model:String(body.model), ...retail});
    if(isLayers && body.confirmedMaxCredits !== cost) throw new SirayaApiError(409,"請確認圖層分離最高預扣點數後再生成");
    const balance = await getBalance(user.id);
    const confirmedCredits = req.headers.get("x-blue-wing-expected-credits");
    if (confirmedCredits !== null && (!/^\d+$/.test(confirmedCredits) || Number(confirmedCredits) !== cost)) {
      return NextResponse.json({ error: { message: "點數已變更，請重新預覽並確認", code: "stale_quote" } }, { status: 409 });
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

    if(isLayers){
      if(refs.length!==1)throw new SirayaApiError(400,"圖層分離需選擇一張原圖");
      validateLayerInput(refs[0]);
      payload.size ??= "2K";payload.output_format="png";delete payload.n;
      const {result}=await paidCall(user.id,cost,"image_layers",String(body.model),async(chargeId)=>{
        const json=await createImage(applyWatermarkDefaults(payload as unknown as ImageGenerationRequest,"image"));
        const layers=parseLayerResponse(json?.data);
        for(const layer of layers){
          layer.url=await persistGeneratedMedia(layer.url,{userId:user.id,kind:"image"});
          if(!layer.url.startsWith('/api/media/'))throw new SirayaApiError(502,"圖層儲存失敗，已取消本次扣點，請稍後重試");
        }
        const settlement=await settleRetailReceipt(user.id,chargeId,json,layers.length);
        if(settlement.credits===null)throw new SirayaApiError(502,"生成失敗，沒有取得可用圖片");
        const creditsSpent=settlement.credits,creditsRefunded=settlement.refunded;
        const layerSetId=await saveLayerSet(user.id,String(body.model),String(body.prompt??''),layers,creditsSpent);
        return {layers,layerSetId,creditsSpent,creditsRefunded,created:json.created??null,cost:json.cost,usage:json.usage};
      },{retail,chargedCredits:r=>r.creditsSpent});
      return NextResponse.json({...result,images:result.layers.map(l=>({url:l.url})),reservedCredits:cost,creditsBalance:await getBalance(user.id)});
    }

    const startedAt = Date.now();
    const { result: json, chargeId } = await paidCall(
      user.id, cost, "image", String(body.model),
      () => createImage(applyWatermarkDefaults(payload as unknown as ImageGenerationRequest, "image")),
      { retail, units: Number(body.n) || 1 }
    );
    try {
      const requestedCount=Number(body.n)||1;
      if(!Array.isArray(json?.data))throw new SirayaApiError(502,"生成失敗，沒有取得可用圖片");
      const images=json.data.flatMap((d:unknown)=>{
        if(!d||typeof d!=="object")return [];
        const entry=d as Record<string,unknown>;
        const url=typeof entry.url==="string"&&entry.url.trim()?entry.url.trim():
          typeof entry.b64_json==="string"&&entry.b64_json.trim()?`data:${sniffImageMimeFromBase64(entry.b64_json)};base64,${entry.b64_json}`:null;
        return url?[{url,revisedPrompt:typeof entry.revised_prompt==="string"?entry.revised_prompt:null}]:[];
      }).slice(0,requestedCount) as {url:string;revisedPrompt:string|null}[];
      if(!images.length)throw new SirayaApiError(502,"生成失敗，沒有取得可用圖片");
      for (const im of images) {
        if (im.url) {
          // Re-host to our own storage: upstream `url` responses are signed
          // and expire (~24h), and b64_json responses are huge inline data
          // URLs — either way, persist once here so 生成紀錄 doesn't quietly
          // turn into a broken image later (or bloat every history payload).
          im.url = await persistGeneratedMedia(im.url, { userId: user.id, kind: "image" });
          await recordGeneration(user.id, { kind: "image", model: String(body.model), prompt: String(body.prompt), url: im.url, durationMs: Date.now() - startedAt });
        }
      }
      const settlement=await settleRetailReceipt(user.id,chargeId,json,images.length);
      const spentLegacy=Math.ceil(cost*images.length/requestedCount);
      const creditsSpent=settlement.metered?settlement.credits:spentLegacy;
      const creditsRefunded=settlement.metered?settlement.refunded:images.length<requestedCount?await settleCharge(user.id,chargeId,spentLegacy):0;
      return NextResponse.json({images,created:json?.created??null,usage:json?.usage??null,
        reservedCredits:cost,billingStatus:creditsSpent===null?"pending":"settled",requestedCount,deliveredCount:images.length,creditsSpent,creditsRefunded,
        creditsBalance:await getBalance(user.id)});
    } catch (err) {
      await refundCharge(user.id, chargeId);
      throw err;
    }

  } catch (err) {
    return errorResponse(err);
  }
}


