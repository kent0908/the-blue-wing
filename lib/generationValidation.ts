import { sizeOptionsFor } from "./imageModels";
import { validateLayerRequest } from "./layerDecomposition";
﻿import { assertPromptSafety } from "./promptSafety";
import { SirayaApiError } from "./siraya";
import { videoResolutionsForModel, normalizeVideoResolution, videoConstraintFor, isWanVideo } from "./videoModels";
import { assertKlingVideoParameters, getKlingVideoModel } from "./klingVideo";
import { assertMiniMaxVideoParameters, getMiniMaxVideoModel } from "./minimaxVideo";
import { isGenerationPickerModel } from "./generationPickerModels";
import { studioVideo } from "./studioVideo";
const bad=()=>{throw new SirayaApiError(400,"生成參數不正確或包含未支援的欄位");};
export function validateGeneration(body:Record<string,unknown>,kind:"image"|"video"|"text"|"imageEdit", workspace: "public" | "business" = "public") {
  const common=["model","prompt"];
  const keys=kind==="image"?["n","size","quality","style","response_format","negative_prompt","seed","background","output_compression","moderation","watermark","assetIds","image","layer_decomposition","output_format","confirmedMaxCredits"]:
    kind==="video"?["seconds","resolution","aspect_ratio","generate_audio","prompt_extend","negative_prompt","seed","extra_body","assetIds","imageUrls","videoUrl","async","generationMode","providerAssetIds","draft","clientRequestId"]:
    kind==="imageEdit"?["image","mask"]:
    ["messages","stream","temperature","max_tokens"];
  if(!body || typeof body!=="object" || Object.keys(body).some(k=>![...common,...keys].includes(k)))bad();
  if(typeof body.model!=="string"||!/^[a-zA-Z0-9._:-]{1,150}$/.test(body.model))bad();
  if (!isGenerationPickerModel(String(body.model))) bad();
  const studio = studioVideo(String(body.model));
  if (studio && (kind !== "video" || String(body.prompt).length > studio.promptMaxChars ||
    ((studio.family === "kling4.5" || studio.family === "omni") && body.generate_audio === false) ||
    (studio.family !== "seedance26" && Array.isArray(body.providerAssetIds) && body.providerAssetIds.length))) bad();
  const klingImage = /^kling-image-4\.0(?:-long)?$/.test(String(body.model));
  if (/^kling(?:-|$)/i.test(String(body.model)) && kind !== (klingImage ? "image" : "video")) bad();
  if (klingImage) {
    body.size ??= String(body.model).endsWith("-long") ? "1K" : "2K";
    if (Array.isArray(body.assetIds) && body.assetIds.length > 4) bad();
  }
  if (getMiniMaxVideoModel(String(body.model)) && kind !== "video") bad();
  if(kind==="image"&&body.layer_decomposition===true&&body.prompt===undefined)body.prompt="";
  if(kind!=="text" && (typeof body.prompt!=="string"||(!body.prompt.trim()&&body.layer_decomposition!==true)||body.prompt.length>12000))bad();
  if(workspace==="public" && kind!=="text") assertPromptSafety(body.prompt, body.negative_prompt, body.style, body.background);
  if(kind==="imageEdit"){
    if(typeof body.image!=="string"||!body.image.trim())bad();
    if(body.mask!==undefined && (typeof body.mask!=="string"||!body.mask.trim()))bad();
  }
  const integer=(key:string,def:number,min:number,max:number)=>{
    const value=body[key]??def;
    if(typeof value!=="number"||!Number.isSafeInteger(value)||value<min||value>max)bad();
    body[key]=value;
  };
  if(kind==="image") {
    integer("n",1,1,klingImage || /^gemini-nano-banana-(?:2\.1|3)$/.test(String(body.model)) ? 1 : 10);
    if(body.layer_decomposition!==undefined&&typeof body.layer_decomposition!=="boolean")bad();
    validateLayerRequest(body);
    if(body.layer_decomposition!==true&&body.size!==undefined && (typeof body.size!=="string"|| !sizeOptionsFor(String(body.model)).includes(body.size)))bad();
  }
  if(kind==="video"){
    if (body.draft !== undefined && typeof body.draft !== "boolean") bad();
    if (body.clientRequestId !== undefined && (typeof body.clientRequestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.clientRequestId))) bad();
    if (body.draft === true && (body.model !== "SIRAYA-Seedance-2.5" || body.resolution !== "480p" || !body.clientRequestId)) {
      throw new SirayaApiError(400, "草稿僅支援 Seedance 2.5、480p，且需要唯一提交編號", "invalid_request_error", "invalid_draft_request");
    }
    if(body.generationMode!==undefined && (typeof body.generationMode!=="string" || body.generationMode.length>40))bad();
    if(body.providerAssetIds!==undefined && (!Array.isArray(body.providerAssetIds)||body.providerAssetIds.length>50||body.providerAssetIds.some((id:unknown)=>typeof id!=="number"||!Number.isSafeInteger(id)||id<1)))bad();
    const constraint = videoConstraintFor(String(body.model));
    const minimax = getMiniMaxVideoModel(String(body.model));
    if ((minimax || getKlingVideoModel(String(body.model))) && Array.isArray(body.providerAssetIds) && body.providerAssetIds.length) bad();
    integer("seconds",minimax?.defaultSeconds ?? 5,constraint.minSeconds,constraint.maxSeconds);
    if (body.aspect_ratio !== undefined && !["adaptive","16:9","9:16","1:1","4:3","3:4","21:9"].includes(String(body.aspect_ratio))) bad();
    if (body.seed !== undefined && (typeof body.seed !== "number" || !Number.isSafeInteger(body.seed) || body.seed < -1 || body.seed > 2147483647)) bad();
    if (body.prompt_extend !== undefined && (!isWanVideo(String(body.model)) || typeof body.prompt_extend !== "boolean")) bad();
    if (isWanVideo(String(body.model)) && body.negative_prompt !== undefined) bad();
    const resolutions = videoResolutionsForModel(String(body.model));
    if (!resolutions.length) throw new SirayaApiError(400, "此影片模型的解析度尚未完成設定，請選擇其他模型。");
    body.resolution ??= normalizeVideoResolution(String(body.model), "480p");
    if (typeof body.resolution !== "string" || !resolutions.some(r => r === body.resolution)) {
      throw new SirayaApiError(400, `此模型僅支援 ${resolutions.join("、")}，請重新選擇解析度。`);
    }
    if (!studio && /^kling(?:-|$)/i.test(String(body.model))) { try { assertKlingVideoParameters(body); } catch { bad(); } }
    if (minimax) { try { assertMiniMaxVideoParameters(body); } catch { bad(); } }
    if(body.extra_body!==undefined){
      const extra=body.extra_body;
      if(!extra||typeof extra!=="object"||Object.keys(extra).some(k=>k!=="watermark")||("watermark" in extra && typeof extra.watermark!=="boolean"))bad();
    }
  }
  if(kind==="text"){
    integer("max_tokens",1024,1,8192);
    if(!Array.isArray(body.messages)||!body.messages.length||body.messages.length>40)bad();
    let chars=0;
    for(const m of body.messages as {role:string;content:string}[]){
      if(!m||!["system","user","assistant"].includes(m.role)||typeof m.content!=="string")bad();
      chars+=m.content.length;
    }
    if(chars>32000)bad();
  }
  for(const k of ["watermark","generate_audio","stream"])if(body[k]!==undefined && typeof body[k]!=="boolean")bad();
  for(const k of ["assetIds","imageUrls"])if(body[k]!==undefined && (!Array.isArray(body[k])||(body[k] as unknown[]).length>50))bad();
}

