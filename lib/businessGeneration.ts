import { registeredSeedanceSources } from "./businessSeedanceRegistry";
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { sql } from "./db";
import { assetPathPrefix, blobConfigured, toPublicAsset, type AssetRow } from "./assets";
import { assetsToDataUrls } from "./assetData";
import { BusinessError, getBusinessCredential, type BusinessAccount } from "./business";
import { assertBusinessSeedanceReferences, buildBusinessSeedancePayload, getSeedanceCapability, type BusinessSeedanceCapability, type BusinessSeedanceMode } from "./businessSeedance";
import { assertBusinessImageParameters, getBusinessImageCapability, type BusinessImageControl } from "./businessImageCapabilities";
import { buildBusinessModelCatalog } from "./businessModelCatalog";
import { buildBusinessDedicatedVideoPayload, getBusinessDedicatedVideoCapability, isHappyWanModel, type BusinessDedicatedVideoCapability } from "./businessDedicatedVideo";
import { buildBusinessWan3Payload, getBusinessWan3Capability, isBusinessWan3SpicyModel, WAN3_MAX_REFERENCE_SECONDS, wan3ReferenceVideoExtension } from "./businessWan3";
import { buildBusinessZImagePayload, type BusinessZImageCapability } from "./businessZImage";
import { getBusinessProviderAsset, resolveBusinessProviderAssets, type BusinessProviderAssetReference } from "./businessProviderAssets";
import { createBusinessReferenceUrls } from "./businessReferenceUrls";
import { resolveBusinessUploadSources, resolveBusinessWanMediaSources, reusableBusinessUploads } from "./businessAssetUploads";
import { resolveBusinessGeneratedImageSources, reusableBusinessGeneratedImageIds } from "./businessGeneratedReferences";
import { snapshotBusinessGeneration, type BusinessGenerationReuseSnapshot } from "./businessGenerationReuse";
import { validateGeneration } from "./generationValidation";
import { businessPromptReviewPolicy, type PromptSafetyCategory } from "./promptSafety";
import { isAdultVerified } from "./adultGate";
import type { UserRow } from "./db";
import { sniffImageMimeFromBase64 } from "./imageMime";
import { createImage, createBusinessImage, createVideo, createBusinessVideo, createChatCompletion, getVideoStatus, listModels, SirayaApiError, type ImageGenerationRequest, type VideoGenerationRequest } from "./siraya";

export type BusinessKind = "image" | "video" | "text";
export type BusinessGenerationStatus = "submitting" | "processing" | "completed" | "failed" | "unknown";
export interface BusinessGenerationRow {
  id: string; account_id: string; user_id: number; credential_id: string; client_request_id: string;
  kind: BusinessKind; model: string; prompt: string; nsfw: boolean; status: BusinessGenerationStatus;
  provider_task_id: string | null; provider_output: BusinessOutput | null;
  output: (BusinessOutput & { reuseInput?: BusinessGenerationReuseSnapshot }) | null;
  error_code: string | null; created_at: string; updated_at: string;
  provider_request_id: string | null; provider_http_status: number | null;
  provider_request_ids: string[]; provider_receipt_count: number;
  submitted_at: string | null; completed_at: string | null; duration_ms: number | string | null;
  provider_cost: string | null; provider_currency: string | null;
  billing_status: "pending" | "matched" | "unavailable"; billing_checked_at: string | null;
  provider_billing_outcome: string | null; provider_duration_ms: string | number | null;
}
interface BusinessOutput { problemPositions?: number[]; images?: { url: string }[]; videoUrl?: string; text?: string }
export interface BusinessModel {
  id: string; displayName: string; modality: BusinessKind; nsfw: boolean; supportsReferences: boolean;
  sizes?: string[]; resolutions?: string[]; minSeconds?: number; maxSeconds?: number;
  aspectRatios?: string[]; supportsAudio?: boolean; defaultSeconds?: number; secondsOptions?: number[];
  nativeAudioOnly?: boolean; nativeAudioResolutions?: string[]; maxReferenceImages?: number; promptMaxChars?: number;
  seedance?: BusinessSeedanceCapability;
  dedicatedVideo?: BusinessDedicatedVideoCapability;
  maxImageCount?: number; imageControls?: BusinessImageControl[];
  zImage?: BusinessZImageCapability;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validProviderTaskId = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_-]{1,2000}$/.test(value) && !/^(?:sk|csk)-/i.test(value);
const pending = ["submitting", "processing"];
const SUBMISSION_EXPIRY_SECONDS = 6 * 60;
const submissionExpiry = `coalesce(submitted_at,created_at)<now()-interval '${SUBMISSION_EXPIRY_SECONDS} seconds'`;
const STATUS_GRACE_SECONDS = 2 * 60;
const STATUS_MAX_UNAVAILABLE_SECONDS = 30 * 60;
const providerStillProcessing = new Set(["processing", "pending", "running", "queued", "submitted", "starting", "in_progress", "in-progress", "created"]);
function fail(code = "invalid_parameters", status = 400): never { throw new BusinessError(code, status); }
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const baseModel = (model: string) => model.replace(/^NSFW-/i, "");

/** The customer's live grants, independent of C-end prices and availability. */
export async function businessModelCatalog(raw: unknown) {
  return buildBusinessModelCatalog(raw);
}

/** A read-only upstream catalogue lookup uses this account's exact key and never the platform credentials. */
export async function availableBusinessModels(userId: number, accountId: string) {
  const credential = await getBusinessCredential(userId, accountId);
  if (!credential) return { models: [] as BusinessModel[], unavailableModels: [], upstreamTotal: 0, needsKey: true };
  let raw: unknown;
  try { raw = await listModels({ apiKey: credential.apiKey }); }
  catch { throw new BusinessError("credential_validation_failed", 502); }
  try { return { ...(await businessModelCatalog(raw)), needsKey: false }; }
  catch { throw new BusinessError("credential_validation_failed", 502); }
}

export function publicBusinessGeneration(row: BusinessGenerationRow) {
  const refs = row.output?.reuseInput?.references ?? [];
  const problems = row.status === "failed" && Array.isArray(row.output?.problemPositions)
    ? row.output.problemPositions.flatMap(position => {
        const ref = refs[position - 1];
        return Number.isInteger(position) && ref ? [{ position, key: ref.key, type: ref.type }] : [];
      }) : [];
  return { ...(problems.length ? { problemReferences: problems } : {}), id: row.id, clientRequestId: row.client_request_id, kind: row.kind, model: row.model, prompt: row.prompt,
    nsfw: row.nsfw, status: row.status, createdAt: row.created_at,
    providerRequestId: row.provider_request_id ?? null, providerHttpStatus: row.provider_http_status ?? null,
    ...(row.status === "failed" && validProviderTaskId(row.provider_task_id) ? { providerTaskId: row.provider_task_id } : {}),
    submittedAt: row.submitted_at ?? null, completedAt: row.completed_at ?? null,
    durationMs: row.duration_ms === null || row.duration_ms === undefined ? null : Number(row.duration_ms),
    providerCost: row.provider_cost ?? null, providerCurrency: row.provider_currency ?? null,
    billingStatus: row.billing_status ?? "pending", billingCheckedAt: row.billing_checked_at ?? null,
    providerBillingOutcome: row.provider_billing_outcome ?? null,
    providerDurationMs: row.provider_duration_ms === null || row.provider_duration_ms === undefined ? null : Number(row.provider_duration_ms),
    ...(row.status === "unknown" && (row.provider_output || row.provider_task_id) ? { canRecheck: true } : {}),
    ...(row.output?.images !== undefined ? { images: row.output.images } : {}),
    ...(row.output?.videoUrl !== undefined ? { videoUrl: row.output.videoUrl } : {}),
    ...(row.output?.text !== undefined ? { text: row.output.text } : {}),
    ...(row.error_code ? { errorCode: row.error_code } : {}) };
}
export function assertBusinessGenerationAge(row: { nsfw: boolean }, user: UserRow) {
  if (row.nsfw && !isAdultVerified(user)) fail("age_unverified", 403);
}

function validateSubmission(value: unknown) {
  if (!record(value) || Object.keys(value).some(key => !["clientRequestId", "kind", "parameters", "editor"].includes(key)) ||
    typeof value.clientRequestId !== "string" || !UUID.test(value.clientRequestId) ||
    !["image", "video", "text"].includes(String(value.kind)) || !record(value.parameters)) fail();
  const kind = value.kind as BusinessKind;
  const parameters = { ...value.parameters };
  const allowed = kind === "image" ? ["model", "prompt", "size", "n", "quality", "negative_prompt", "seed", "assetIds", "businessAssetIds", "referenceGenerationIds", "background", "output_format", "output_compression", "moderation", "prompt_extend"] :
    kind === "video" ? ["model", "prompt", "seconds", "resolution", "aspect_ratio", "generate_audio", "negative_prompt", "seed", "watermark", "prompt_extend", "assetIds", "personalVideoIds", "businessAssetIds", "businessVideoIds", "businessAudioIds", "referenceGenerationIds", "mode", "providerAssets", "output_format", "referenceOrder"] :
    ["model", "prompt", "max_tokens", "temperature"];
  if (Object.keys(parameters).some(key => !allowed.includes(key)) || typeof parameters.model !== "string" ||
    !/^[a-zA-Z0-9._:-]{1,150}$/.test(parameters.model) || typeof parameters.prompt !== "string" ||
    !parameters.prompt.trim() || parameters.prompt.length > 12000) fail();
  // Key fields are encrypted separately; pasted credentials must never become a plaintext prompt/history row.
  if ([parameters.prompt, parameters.negative_prompt].some(value => typeof value === "string" && /\b(?:sk|csk)-[A-Za-z0-9_-]{16,}/i.test(value))) fail();

  if (parameters.negative_prompt !== undefined && (typeof parameters.negative_prompt !== "string" || parameters.negative_prompt.length > 4000)) fail();
  if (parameters.seed !== undefined && (typeof parameters.seed !== "number" || !Number.isSafeInteger(parameters.seed) || parameters.seed < -1 || parameters.seed > (parameters.model === "magi-2" ? 4294967295 : 2147483647))) fail();
  if (parameters.assetIds !== undefined && (!Array.isArray(parameters.assetIds) || parameters.assetIds.length > (kind === "video" ? 50 : 16) || parameters.assetIds.some(id => typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) || new Set(parameters.assetIds).size !== parameters.assetIds.length)) fail();
  const sourceImageLimit = kind === "video" ? getSeedanceCapability(parameters.model)?.references.image ?? 16 : 16;
  if (parameters.businessAssetIds !== undefined) {
    if (!Array.isArray(parameters.businessAssetIds) || parameters.businessAssetIds.length > sourceImageLimit || parameters.businessAssetIds.some(id => typeof id !== "string" || !UUID.test(id)) ||
      new Set(parameters.businessAssetIds.map(id => id.toLowerCase())).size !== parameters.businessAssetIds.length) fail("invalid_reference");
    parameters.businessAssetIds = parameters.businessAssetIds.map(id => id.toLowerCase());
  }
  if (parameters.businessVideoIds !== undefined) {
    const capability = getBusinessWan3Capability(parameters.model) ?? getBusinessDedicatedVideoCapability(parameters.model);
    if (capability?.family !== "wan3.0" && capability?.family !== "happywan" && capability?.family !== "magi2") fail("invalid_reference");
    if (!capability || !Array.isArray(parameters.businessVideoIds) ||
        parameters.businessVideoIds.length > capability.maxReferenceVideos ||
        parameters.businessVideoIds.some(id => typeof id !== "string" || !UUID.test(id))) fail("invalid_reference");
    const ids = parameters.businessVideoIds.map(id => (id as string).toLowerCase());
    const combined = [...(parameters.businessAssetIds as string[] | undefined ?? []), ...ids];
    if (new Set(combined).size !== combined.length) fail("invalid_reference");
    parameters.businessVideoIds = ids;
  }
  if (parameters.personalVideoIds !== undefined) {
    const capability = getBusinessWan3Capability(parameters.model) ?? getBusinessDedicatedVideoCapability(parameters.model);
    if (capability?.family !== "wan3.0" && capability?.family !== "happywan" && capability?.family !== "magi2") fail("invalid_reference");
    const imageIds = (parameters.assetIds ?? []) as number[];
    const businessClips = (parameters.businessVideoIds ?? []) as string[];
    const ids = parameters.personalVideoIds;
    if (!capability || !Array.isArray(ids) || ids.length + businessClips.length > capability.maxReferenceVideos ||
      ids.some(id => typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || imageIds.includes(id)) ||
      new Set(ids).size !== ids.length) fail("invalid_reference");
  }
  if (parameters.businessAudioIds !== undefined) {
    const capability = getBusinessWan3Capability(parameters.model) ?? getBusinessDedicatedVideoCapability(parameters.model);
    if (capability?.family !== "wan3.0" && capability?.family !== "happywan" && capability?.family !== "magi2") fail("invalid_reference");
    const ids = parameters.businessAudioIds;
    if (!capability || !Array.isArray(ids) || ids.length > capability.maxReferenceAudio ||
      ids.some(id => typeof id !== "string" || !UUID.test(id))) fail("invalid_reference");
    const normalized = ids.map(id => (id as string).toLowerCase());
    const all = [...(parameters.businessAssetIds as string[] ?? []), ...(parameters.businessVideoIds as string[] ?? []), ...normalized];
    if (new Set(all).size !== all.length) fail("invalid_reference");
    parameters.businessAudioIds = normalized;
  }
  if (parameters.referenceGenerationIds !== undefined) {
    if (!Array.isArray(parameters.referenceGenerationIds) || parameters.referenceGenerationIds.length > sourceImageLimit || parameters.referenceGenerationIds.some(id => typeof id !== "string" || !UUID.test(id)) ||
      new Set(parameters.referenceGenerationIds.map(id => id.toLowerCase())).size !== parameters.referenceGenerationIds.length) fail("invalid_reference");
    parameters.referenceGenerationIds = parameters.referenceGenerationIds.map(id => id.toLowerCase());
  }
  if (parameters.providerAssets !== undefined && (!Array.isArray(parameters.providerAssets) || parameters.providerAssets.length > 50 || parameters.providerAssets.some(ref => !record(ref) || Object.keys(ref).some(key => !["id", "type"].includes(key)) || typeof ref.id !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$/.test(ref.id) || !["image", "video", "audio"].includes(String(ref.type))) || new Set(parameters.providerAssets.map(ref => (ref as { id: string }).id)).size !== parameters.providerAssets.length)) fail();
  if (parameters.referenceOrder !== undefined && (!Array.isArray(parameters.referenceOrder) || parameters.referenceOrder.length > 50 || parameters.referenceOrder.some(key => typeof key !== "string" || !/^(?:local:[1-9]\d*|provider:[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}|(?:business|generated):[0-9a-fA-F-]{36})$/.test(key)) || new Set(parameters.referenceOrder).size !== parameters.referenceOrder.length)) fail();
  if (Array.isArray(parameters.referenceOrder)) {
    const order = parameters.referenceOrder.map(key => /^(?:business|generated):/.test(key) ? key.toLowerCase() : key);
    if (new Set(order).size !== order.length) fail("invalid_reference");
    parameters.referenceOrder = order;
  }
  return { clientRequestId: value.clientRequestId, kind, parameters, editor: value.editor };
}

async function normalizedParameters(kind: BusinessKind, parameters: Record<string, unknown>, model: BusinessModel, userId: number, accountId: string, credential: { id: string; apiKey: string }): Promise<Record<string, unknown>> {
  const payload = { ...parameters };
  const assetIds = payload.assetIds as number[] | undefined;
  const ownUploads = (parameters.businessAssetIds ?? []) as string[];
  const ownClips = (parameters.businessVideoIds ?? []) as string[];
  const generatedIds = (parameters.referenceGenerationIds ?? []) as string[];
  // Workflow IDs are server-only routing data, never native provider fields.
  const adapterParameters = { ...parameters }; delete adapterParameters.referenceGenerationIds;
  delete payload.referenceGenerationIds;
  if (kind === "image") {
    if (model.zImage) {
      try { return buildBusinessZImagePayload(adapterParameters, (assetIds?.length ?? 0) + ownUploads.length + generatedIds.length); }
      catch { fail(); }
    }
    let caps: ReturnType<typeof getBusinessImageCapability>;
    try { caps = assertBusinessImageParameters(adapterParameters, (assetIds?.length ?? 0) + ownUploads.length + generatedIds.length); }
    catch { fail(); }
    payload.n ??= 1; payload.size ??= caps.sizes[0];
    delete payload.assetIds; delete payload.businessAssetIds;
    const refs: string[] = [];
    if (assetIds?.length) {
      const inlineMaxBytes = model.id.toLowerCase() === "gemini-nano-banana-2.1" ? 7_000_000 : 10 * 1024 * 1024;
      const { rows } = await sql.query<{ id: number; content_type: string; size: number }>(
        "select id,content_type,size from assets where user_id=$1 and id=any($2::bigint[])", [userId, assetIds]);
      if (rows.length !== assetIds.length || rows.some(asset => !["image/png", "image/jpeg", "image/webp"].includes(asset.content_type) || Number(asset.size) > inlineMaxBytes) || rows.reduce((sum, asset) => sum + Number(asset.size), 0) > 20 * 1024 * 1024) fail("invalid_reference");
      refs.push(...await assetsToDataUrls(userId, assetIds, caps.maxReferenceImages));
      if (refs.length !== assetIds.length) fail("invalid_reference");
    }
    if (ownUploads.length) {
      const resolved = await resolveBusinessUploadSources(userId, accountId, credential.id, ownUploads, model.nsfw);
      if (resolved.length !== ownUploads.length || resolved.some(ref => ref.type !== "image")) fail("invalid_reference");
      refs.push(...resolved.map(ref => ref.url));
    }
    if (generatedIds.length) {
      const resolved = await resolveBusinessGeneratedImageSources(userId, accountId, credential.id, generatedIds, model.nsfw);
      if (resolved.length !== generatedIds.length || resolved.some(ref => ref.type !== "image")) fail("invalid_reference");
      refs.push(...resolved.map(ref => ref.url));
    }
    if (refs.length) payload.image = refs.length === 1 ? refs[0] : refs;
    if (caps.supportsSequentialImageGeneration) payload.sequential_image_generation = "disabled";
    // Seedream 5.0 Pro has a single-image contract. Keep n=1 in the
    // workspace snapshot and quote, but leave it out of the upstream payload.
    if (caps.family === "seedream" && !caps.supportsSequentialImageGeneration) delete payload.n;
    return payload;
  }
  if (kind === "video" && model.seedance) {
    delete adapterParameters.businessAssetIds;
    const providerAssets = (parameters.providerAssets ?? []) as BusinessProviderAssetReference[];
    const mode = (parameters.mode ?? "freestyle") as BusinessSeedanceMode;
    const types = [...[...(assetIds ?? []), ...ownUploads, ...generatedIds].map(() => ({ type: "image" as const })), ...providerAssets];
    const keys = [...(assetIds ?? []).map(id => `local:${id}`), ...ownUploads.map(id => `business:${id}`), ...generatedIds.map(id => `generated:${id}`), ...providerAssets.map(ref => `provider:${ref.id}`)];
    const referenceOrder = (parameters.referenceOrder ?? keys) as string[];
    if (referenceOrder.length !== keys.length || referenceOrder.some(key => !keys.includes(key))) fail("invalid_reference");
    try {
      assertBusinessSeedanceReferences(model.seedance, mode, types);
      // Validate scalar parameters/counts before private storage/provider reads.
      buildBusinessSeedancePayload(adapterParameters, types.map((ref, index) => ({ type: ref.type, url: `owned-reference-${index}` })));
    } catch { fail(); }
    const mapPosition = (group: string[]) => (error: unknown): never => {
      if (error instanceof BusinessError) {
        const source = group[(error.referenceIndex ?? (group.length === 1 ? 1 : 0))-1];
        error.referenceIndex = source ? referenceOrder.indexOf(source)+1 : undefined;
      }
      throw error;
    };
    const local = assetIds?.length ? await createBusinessReferenceUrls(userId, accountId, credential.id, assetIds, model.nsfw)
      .catch(mapPosition(assetIds.map(id=>"local:"+id))) : [];
    const constraints = { minSide: 300, minAspectRatio: 0.4, maxAspectRatio: 2.5, maxBytes: 30 * 1024 * 1024 - 1, mimeTypes: ["image/png", "image/jpeg", "image/webp"] };
    const sourceImageLimit = model.seedance.references.image;
    const originals = ownUploads.length ? await resolveBusinessUploadSources(userId, accountId, credential.id, ownUploads, model.nsfw, constraints, sourceImageLimit, providerAssets.map(asset => asset.id)).catch(mapPosition(ownUploads.map(id=>"business:"+id))) : [];
    const generated = generatedIds.length ? await resolveBusinessGeneratedImageSources(userId, accountId, credential.id, generatedIds, model.nsfw, constraints, sourceImageLimit).catch(mapPosition(generatedIds.map(id=>"generated:"+id))) : [];
    const registered = providerAssets.length ? await resolveBusinessProviderAssets(providerAssets, { apiKey: credential.apiKey }).catch(mapPosition(providerAssets.map(ref=>"provider:"+ref.id))) : [];
    if (local.length !== (assetIds?.length ?? 0) || originals.length !== ownUploads.length || generated.length !== generatedIds.length || registered.length !== providerAssets.length) fail("invalid_reference");
    const resolved = new Map([...local, ...originals, ...generated, ...registered].map((ref, index) => [keys[index], ref]));
    const trusted = await registeredSeedanceSources({userId,accountId,credential}, referenceOrder, referenceOrder.map(key => resolved.get(key)!));
    try { return buildBusinessSeedancePayload(adapterParameters, trusted); }
    catch { fail(); }
  }
  if (kind === "video" && model.dedicatedVideo) {
    // These dedicated providers consume signed HTTPS images, not Seedance asset:// IDs.
    const { family, supportsPersonalReferences, acceptsReferenceOrder, referenceImageRules } = model.dedicatedVideo;
    if (["providerAssets", "output_format"].some(key => parameters[key] !== undefined) ||
      (!supportsPersonalReferences && assetIds !== undefined) ||
      (!acceptsReferenceOrder && parameters.referenceOrder !== undefined)) fail();
    const localIds = assetIds ?? [];
    const personalClips = (parameters.personalVideoIds ?? []) as number[];
    const audioIds = (parameters.businessAudioIds ?? []) as string[];
    const clipKeys = new Set([...personalClips.map(id => `local:${id}`), ...ownClips.map(id => `business:${id}`)]);
    const audioKeys = new Set(audioIds.map(id => `business:${id}`));
    const keys = [...localIds.map(id => `local:${id}`), ...ownUploads.map(id => `business:${id}`), ...clipKeys, ...audioKeys, ...generatedIds.map(id => `generated:${id}`)];
    const referenceOrder = (parameters.referenceOrder ?? keys) as string[];
    if (referenceOrder.length !== keys.length || referenceOrder.some(key => !keys.includes(key))) fail("invalid_reference");
    delete adapterParameters.assetIds;
    delete adapterParameters.referenceOrder;
    delete adapterParameters.businessAssetIds;
    delete adapterParameters.personalVideoIds;
    delete adapterParameters.businessVideoIds;
    delete adapterParameters.businessAudioIds;
    const buildPayload = family === "wan3.0" ? buildBusinessWan3Payload : buildBusinessDedicatedVideoPayload;
    const types = referenceOrder.map((key, index) => ({
      type: clipKeys.has(key) ? "video" as const : audioKeys.has(key) ? "audio" as const : "image" as const,
      url: `https://owned.invalid/reference-${index}`,
    }));
    try { buildPayload(adapterParameters, types); } catch { fail(); }
    const local = localIds.length ? await createBusinessReferenceUrls(userId, accountId, credential.id, localIds, model.nsfw, "wan") : [];
    const refs = ownUploads.length ? await resolveBusinessUploadSources(userId, accountId, credential.id, ownUploads, model.nsfw, referenceImageRules) : [];
    const clips = [
      ...(personalClips.length ? await createBusinessReferenceUrls(userId, accountId, credential.id, personalClips, model.nsfw, "wan-video") : []),
      ...(ownClips.length ? await resolveBusinessWanMediaSources(userId, accountId, credential.id, ownClips, model.nsfw, "video") : []),
    ];
    const generated = generatedIds.length ? await resolveBusinessGeneratedImageSources(userId, accountId, credential.id, generatedIds, model.nsfw, referenceImageRules) : [];
    const audios = audioIds.length ? await resolveBusinessWanMediaSources(userId, accountId, credential.id, audioIds, model.nsfw, "audio") : [];
    const happywan = family === "happywan";
    const durationLimit = happywan ? 45 : family === "magi2" ? 30 : WAN3_MAX_REFERENCE_SECONDS;
    if ((happywan || family === "magi2") && [...clips, ...audios].some(ref => ref.duration < 2)) fail("invalid_reference");
    if (audios.reduce((sum, clip) => sum + clip.duration, 0) > durationLimit) fail("wan_audio_invalid");
    const resolved = [...local, ...refs, ...clips, ...audios, ...generated];
    if (local.length !== localIds.length || refs.length !== ownUploads.length || generated.length !== generatedIds.length ||
      clips.length !== personalClips.length + ownClips.length || audios.length !== audioIds.length || [...local, ...refs, ...generated].some(ref => ref.type !== "image")) fail("invalid_reference");
    const inputSeconds = clips.reduce((sum, clip) => sum + clip.duration, 0);
    const outputSeconds = Number(parameters.seconds ?? model.defaultSeconds ?? 5);
    if (inputSeconds > durationLimit || (family === "wan3.0" && outputSeconds !== -1 && inputSeconds + outputSeconds > 30)) fail("wan_video_duration");
    const byKey = new Map(keys.map((key, index) => [key, resolved[index]]));
    try { return buildPayload(adapterParameters, referenceOrder.map(key => byKey.get(key)!)); } catch { fail(); }
  }
  // Seedance-only controls must never leak to another adapter or bypass its reviewed contract.
  if (generatedIds.length) fail("invalid_reference");
  if (["mode", "providerAssets", "output_format", "referenceOrder"].some(key => parameters[key] !== undefined)) fail();
  if (model.promptMaxChars && String(payload.prompt).length > model.promptMaxChars) fail();
  const imageCount = (assetIds?.length ?? 0) + ownUploads.length;
  if (imageCount && (!model.supportsReferences || imageCount > (model.maxReferenceImages ?? 4))) fail("invalid_reference");
  delete payload.assetIds;
  delete payload.businessAssetIds;
  if (kind === "video") {
    payload.seconds ??= model.defaultSeconds;
    payload.resolution ??= model.resolutions?.includes("720p") ? "720p" : model.resolutions?.[0];
    payload.aspect_ratio ??= model.aspectRatios?.[0] ?? "16:9";
    if (model.secondsOptions && !model.secondsOptions.includes(Number(payload.seconds))) fail();
    if (payload.generate_audio !== undefined && !model.supportsAudio) fail();
    if (payload.aspect_ratio !== undefined && !model.aspectRatios?.includes(String(payload.aspect_ratio))) fail();
  } else {
    if (payload.temperature !== undefined && (typeof payload.temperature !== "number" || !Number.isFinite(payload.temperature) || payload.temperature < 0 || payload.temperature > 2)) fail();
    if (payload.max_tokens !== undefined && (typeof payload.max_tokens !== "number" || !Number.isSafeInteger(payload.max_tokens) || payload.max_tokens < 1 || payload.max_tokens > 4096)) fail();
    payload.messages = [{ role: "user", content: payload.prompt }];
    delete payload.prompt;
    payload.max_tokens ??= 1024;
  }
  try {
    // Shared model limits include the NSFW seedance aliases; canonical base supplies exact-match families (Wan / Veo).
    validateGeneration({ ...payload, model: baseModel(model.id) }, kind, "business");
  } catch {
    fail();
  }
  if (assetIds?.length) {
    if (!model.supportsReferences) fail();
    const { rows } = await sql.query<{ id: number; content_type: string; size: number }>(
      "select id,content_type,size from assets where user_id=$1 and id=any($2::bigint[])", [userId, assetIds]);
    if (rows.length !== assetIds.length || rows.some(asset => !["image/png", "image/jpeg", "image/webp"].includes(asset.content_type) || Number(asset.size) > 10 * 1024 * 1024) || rows.reduce((sum, asset) => sum + Number(asset.size), 0) > 20 * 1024 * 1024) fail("invalid_reference");
    const refs = await assetsToDataUrls(userId, assetIds, model.maxReferenceImages ?? 4);
    if (refs.length !== assetIds.length) fail("invalid_reference");
    if (kind === "video") payload.input_references = refs.map(url => ({ type: "image", url }));
  }
  if (kind === "video" && ownUploads.length) {
    const sources = await resolveBusinessUploadSources(userId, accountId, credential.id, ownUploads, model.nsfw, {
      minSide: 1, maxBytes: 10 * 1024 * 1024, mimeTypes: ["image/png", "image/jpeg", "image/webp"],
    });
    payload.input_references = [...(payload.input_references as unknown[] ?? []), ...sources];
  }
  if (kind === "video" && /^(?:veo-3\.1-generate-001|(?:(?:NSFW|SIRAYA)-)*(?:ByteDance-)?Seedance-1\.(?:0|5)-pro(?:-fast)?)$/i.test(model.id) && Array.isArray(payload.input_references)) {
    payload.frame_images = [{ frame_type: "first_frame", image_url: payload.input_references[0].url }];
    delete payload.input_references;
  }
  if (kind === "video") payload.async = true;
  return payload;
}

async function reserveGeneration(user: UserRow, account: BusinessAccount, credentialId: string, submission: ReturnType<typeof validateSubmission>, model: BusinessModel, risk: PromptSafetyCategory | null) {
  const client = await sql.connect();
  try {
    await client.query("BEGIN");
    const accountRow = await client.query("select id from business_accounts where id=$1 and user_id=$2 and status='approved' for update", [account.id, user.id]);
    if (!accountRow.rows.length) fail("business_not_approved", 403);
    const duplicate = await client.query<BusinessGenerationRow>("select * from business_generations where account_id=$1 and user_id=$2 and client_request_id=$3", [account.id, user.id, submission.clientRequestId]);
    if (duplicate.rows[0]) { await client.query("COMMIT"); return { row: duplicate.rows[0], duplicate: true }; }
    const active = await client.query("select id from business_credentials where id=$1 and account_id=$2 and user_id=$3 and is_active and revoked_at is null", [credentialId, account.id, user.id]);
    if (!active.rows.length) fail("credential_changed", 409);
    const count = await client.query<{ count: string }>(`select count(*) from business_generations
      where account_id=$1 and status=any($2::text[]) and not (status='submitting' and ${submissionExpiry})
      and not (status='processing' and provider_task_id is null and provider_output is null
        and coalesce(submitted_at,created_at)<now()-interval '${STATUS_GRACE_SECONDS} seconds')`, [account.id, pending]);
    if (Number(count.rows[0]?.count ?? 0) >= 4) fail("too_many_concurrent", 429);
    const reuseInput = snapshotBusinessGeneration(submission.parameters, submission.editor, model.dedicatedVideo?.family === "wan3.0" || model.dedicatedVideo?.family === "happywan" || model.dedicatedVideo?.family === "magi2");
    const inserted = await client.query<BusinessGenerationRow>(`insert into business_generations(id,account_id,user_id,credential_id,client_request_id,kind,model,prompt,nsfw,status,output,risk_category)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,'submitting',$10::jsonb,$11) returning *`,
    [randomUUID(), account.id, user.id, credentialId, submission.clientRequestId, submission.kind, model.id, submission.parameters.prompt, model.nsfw, JSON.stringify({ reuseInput }), risk]);
    await client.query("COMMIT");
    return { row: inserted.rows[0], duplicate: false };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

function validSource(source: string, kind: "image" | "video", model?: string) {
  if (kind === "image" && /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=\r\n]+$/.test(source)) return true;
  try {
    const url = new URL(source);
    // Fixed upstream only; never fetch arbitrary client input or private-network URLs.
    // Official MiniMax Query Task examples use cdn.hailuoai.com; feature-highlight
    // references use filecdn.minimax.chat. Kling's official docs serve through
    // *.klingai.com (p4-kling/s15-kling); only this vendor-controlled root is added.
    // https://platform.minimax.io/docs/api-reference/video-generation-v2-query
    // https://platform.minimax.io/docs/guides/video-prompt
    // https://kling.ai/document-api/apiReference/model/textToVideo
    const exact = ["cdn.hailuoai.com", "filecdn.minimax.chat"].includes(url.hostname);
    // These exact hosts were observed on successful SIRAYA task status responses.
    const wanSpicy = kind === "video" && isBusinessWan3SpicyModel(model) && url.hostname === "usercontent1.carrothub.ai";
    const wanPrime = kind === "video" && (model === "wan3.0-video-prime" || model === "wan3.0-video-prime-spicy") &&
      url.hostname === "mule-router-assets.muleusercontent.com";
    // Reuse only the exact SIRAYA CDN hosts already trusted above, scoped to Z Image.
    const zImage = kind === "image" && (model === "z-image-spicy" || model === "z-image-spicy-pro") &&
      ["usercontent1.carrothub.ai", "mule-router-assets.muleusercontent.com"].includes(url.hostname);
    const vendor = ["volces.com", "amazonaws.com", "googleusercontent.com", "googleapis.com", "siraya.ai", "openaiusercontent.com", "blob.core.windows.net", "aliyuncs.com", "klingai.com"].some(host => url.hostname === host || url.hostname.endsWith(`.${host}`));
    return url.protocol === "https:" && !url.username && !url.password && !url.port && (exact || vendor || wanSpicy || wanPrime || zImage);
  } catch { return false; }
}

async function persistBusinessMedia(source: string, row: BusinessGenerationRow, kind: "image" | "video", providerKey?: string) {
  if (!blobConfigured() || !validSource(source, kind, row.model)) fail("storage_unavailable", 503);
  let bytes: Buffer;
  let contentType: string;
  const data = /^data:(image\/(?:png|jpeg|webp));base64,([\s\S]+)$/.exec(source);
  const maxBytes = kind === "image" ? 30 * 1024 * 1024 : 200 * 1024 * 1024;
  if (data) {
    if (data[2].length > maxBytes * 1.4) fail("storage_unavailable", 503);
    bytes = Buffer.from(data[2], "base64"); contentType = data[1];
  } else {
    const veoContent = kind === "video" && usesVideoContentEndpoint(row.model) && row.provider_task_id &&
      source === veoContentUrl(row.provider_task_id);
    if (veoContent && !providerKey) fail("storage_unavailable", 503);
    const response = await fetch(source, { signal: AbortSignal.timeout(120000), redirect: "error",
      ...(veoContent && { headers: { Authorization: `Bearer ${providerKey}` } }) });
    if (!response.ok || !response.body || Number(response.headers.get("content-length") ?? 0) > maxBytes) { await response.body?.cancel(); fail("storage_unavailable", 503); }
    contentType = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (kind === "image" ? !["image/png", "image/jpeg", "image/webp"].includes(contentType) : !["video/mp4", "video/webm", "video/quicktime"].includes(contentType)) { await response.body.cancel(); fail("storage_unavailable", 503); }
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let length = 0;
    try { while (true) { const chunk = await reader.read(); if (chunk.done) break; length += chunk.value.byteLength; if (length > maxBytes) { await reader.cancel(); fail("storage_unavailable", 503); } chunks.push(chunk.value); } }
    finally { reader.releaseLock(); }
    bytes = Buffer.concat(chunks);
  }
  const ext = contentType === "image/jpeg" ? "jpg" : contentType === "video/quicktime" ? "mov" : contentType.split("/")[1];
  const blob = await put(`business/${row.account_id}/${row.nsfw ? "adult" : "standard"}/${row.id}-${randomUUID()}.${ext}`, bytes, { access: "private", contentType, addRandomSuffix: false });
  return `/api/business/media/${blob.pathname.slice("business/".length)}`;
}

function usesVideoContentEndpoint(model: string) {
  return ["veo-3.1-generate-001", "magi-2", "kling-4.5-preview", "SIRAYA-Seedance-2.6", "NSFW-Seedance-2.6", "SIRAYA-Seedance-2.6-flash", "NSFW-Seedance-2.6-flash", "gemini-omni-1.1-flash-preview"].includes(model) || isHappyWanModel(model);
}

function veoContentUrl(taskId: string) {
  return `https://llm.siraya.ai/v1/videos/${encodeURIComponent(taskId)}/content`;
}

async function updateGeneration(row: BusinessGenerationRow, status: BusinessGenerationStatus, output: BusinessOutput | null, errorCode: string | null, providerOutput?: BusinessOutput | null, taskId?: string | null) {
  const completedAt = ["completed", "failed"].includes(status) ? new Date().toISOString() : null;
  const started = row.submitted_at ? new Date(row.submitted_at).getTime() : NaN;
  const duration = completedAt && Number.isFinite(started) ? Math.max(0, new Date(completedAt).getTime() - started) : null;
  const result = await sql.query<BusinessGenerationRow>(`update business_generations set status=$1,
    output=case when output ? 'reuseInput' then coalesce($2::jsonb,'{}'::jsonb) || jsonb_build_object('reuseInput',output->'reuseInput') else $2::jsonb end,error_code=$3,
    provider_output=coalesce($4::jsonb,provider_output),provider_task_id=coalesce($5,provider_task_id),
    provider_request_id=coalesce($9,provider_request_id),provider_http_status=coalesce($10,provider_http_status),
    provider_request_ids=$11::text[],provider_receipt_count=$12,
    completed_at=coalesce(completed_at,$13::timestamptz),duration_ms=coalesce(duration_ms,$14::bigint),updated_at=now()
    where id=$6 and account_id=$7 and user_id=$8 returning *`, [status, output ? JSON.stringify(output) : null, errorCode,
    providerOutput ? JSON.stringify(providerOutput) : null, taskId ?? null, row.id, row.account_id, row.user_id,
    row.provider_request_id ?? null, row.provider_http_status ?? null, row.provider_request_ids ?? [], row.provider_receipt_count ?? 0, completedAt, duration]);
  return result.rows[0];
}

async function finishMedia(row: BusinessGenerationRow, source: BusinessOutput, providerKey?: string) {
  try {
    const output: BusinessOutput = {};
    if (source.images) output.images = await Promise.all(source.images.map(async image => ({ url: await persistBusinessMedia(image.url, row, "image") })));
    if (source.videoUrl) output.videoUrl = await persistBusinessMedia(source.videoUrl, row, "video", providerKey);
    return await updateGeneration(row, "completed", output, null);
  } catch { return updateGeneration(row, "processing", null, "storage_unavailable"); }
}

// Documented SIRAYA and BytePlus ModelArk identifiers, independent of error messages.
const providerPolicyIdentifiers = new Set([
  "content_policy_violation",
  "SensitiveContentDetected",
  "InputTextSensitiveContentDetected", "InputImageSensitiveContentDetected",
  "InputVideoSensitiveContentDetected", "InputAudioSensitiveContentDetected",
  "OutputTextSensitiveContentDetected", "OutputImageSensitiveContentDetected",
  "OutputVideoSensitiveContentDetected", "OutputAudioSensitiveContentDetected",
  "InputTextSensitiveContentDetected.PolicyViolation", "InputImageSensitiveContentDetected.PolicyViolation",
  "InputVideoSensitiveContentDetected.PolicyViolation", "InputAudioSensitiveContentDetected.PolicyViolation",
  "OutputImageSensitiveContentDetected.PolicyViolation", "OutputVideoSensitiveContentDetected.PolicyViolation",
  "OutputAudioSensitiveContentDetected.PolicyViolation", "InputImageSensitiveContentDetected.PrivacyInformation",
  "InputVideoSensitiveContentDetected.PrivacyInformation", "OutputImageSensitiveContentDetected.DeepFake",
]);

function isProviderContentPolicy(error: unknown) {
  return record(error) && [error.code, error.type].some(value => typeof value === "string" && providerPolicyIdentifiers.has(value));
}

// Only classify documented structured identifiers. Provider prose may contain
// prompts, signed material URLs, and other private request details.
function structuredProviderError(error: unknown): string | undefined {
  if (!record(error)) return;
  if (isProviderContentPolicy(error)) return "provider_content_policy";
  const ids = new Set([error.code, error.type].map(value => typeof value === "string" ? value : ""));
  if (ids.has("model_not_found")) return "provider_model_not_found";
  if (ids.has("InvalidParameter.TaskTypeMismatch")) return "provider_mode_mismatch";
  if (ids.has("authentication_error") || ids.has("permission_denied_error") || ids.has("permission_error") || ids.has("pool_access_denied")) return "provider_unauthorized";
  if (ids.has("rate_limit_error")) return "provider_rate_limit";
  if (ids.has("timeout_error")) return "provider_timeout";
  if (ids.has("invalid_request_error") || ids.has("context_length_exceeded") || ids.has("unsupported_params_error") || ids.has("unprocessable_entity_error")) return "provider_invalid_input";
}

function terminalVideoError(result: Record<string, unknown>): string | undefined {
  const status = typeof result.status === "string" ? result.status.toLowerCase() : "";
  if (isProviderContentPolicy(result.error)) return "provider_content_policy";
  if (status === "cancelled" || status === "canceled") return "provider_cancelled";
  if (status === "failed" || status === "error") return structuredProviderError(result.error) ?? "provider_failed";
}

// Store only allowlisted reasons and bounded positions. Never persist upstream text or signed URLs.
function seedanceProblem(row: BusinessGenerationRow, error: unknown) {
  if (!getSeedanceCapability(row.model)) return;
  const message = typeof error === "string" ? error : record(error) && typeof error.message === "string" ? error.message : "";
  const text = message.slice(0,2048);
  const realPerson = /(?:input image|reference image|input video).{0,400}may contain (?:a )?real person/i.test(text);
  const refs = row.output?.reuseInput?.references ?? [];
  const positions = new Set<number>();
  // Router's content[0] is the text. input_references and frame_images are zero-based.
  for (const [,field,index] of text.matchAll(/\b(content|input_references|frame_images)\[(\d{1,2})\]/gi)) {
    const position = Number(index)+(field.toLowerCase()==="content"?0:1);
    const ref = refs[position-1];
    if (ref && (!realPerson || ref.type === (/input video/i.test(text)?"video":"image"))) positions.add(position);
  }
  if (realPerson || positions.size) return {realPerson, output:{problemPositions:[...positions]}};
}

function failVideo(row: BusinessGenerationRow, error: unknown, code: string, taskId?: string | null) {
  const issue = seedanceProblem(row,error);
  return updateGeneration(row, "failed", issue?.output ?? null, issue?.realPerson ? "seedance_real_person" : code, null, taskId);
}

function providerErrorCode(error: unknown) {
  if (error instanceof SirayaApiError) {
    if (isProviderContentPolicy(error)) return "provider_content_policy";
    if ([401, 403].includes(error.status)) return "provider_unauthorized";
    if (error.status === 402) return "provider_quota";
    if (error.status === 429) return "provider_rate_limit";
    // A timeout during the paid POST does not establish whether a job started.
    if (error.status === 408) return "outcome_unknown";
    const reason = structuredProviderError(error);
    if (reason && error.status >= 400 && error.status < 500) return reason;
    if (error.status >= 400 && error.status < 500) return "provider_rejected";
  }
  return "outcome_unknown";
}

/** A worker that stopped after dispatch leaves an uncertain receipt. A worker that never dispatched can fail safely. */
async function settleInterruptedSubmission(row: BusinessGenerationRow, expiredOnly: boolean) {
  const result = await sql.query<BusinessGenerationRow>(`update business_generations
    set status=case when submitted_at is null then 'failed' else 'unknown' end,
        error_code=case when submitted_at is null then 'submission_interrupted' else 'outcome_unknown' end,
        completed_at=case when submitted_at is null then now() else completed_at end,updated_at=now()
    where id=$1 and account_id=$2 and user_id=$3 and status='submitting' and (not $4::boolean or ${submissionExpiry}) returning *`,
    [row.id, row.account_id, row.user_id, expiredOnly]);
  return result.rows[0] ?? row;
}

export async function createBusinessGeneration(user: UserRow, account: BusinessAccount, body: unknown, schedule?: (work: () => Promise<void>) => void) {
  const submission = validateSubmission(body);
  // Durable replay before credential lookup/model catalog changes; never call a model twice for the same UUID.
  const existing = await sql.query<BusinessGenerationRow>("select * from business_generations where account_id=$1 and user_id=$2 and client_request_id=$3", [account.id, user.id, submission.clientRequestId]);
  if (existing.rows[0]) { assertBusinessGenerationAge(existing.rows[0], user); return { row: existing.rows[0], duplicate: true }; }
  const credential = await getBusinessCredential(user.id, account.id);
  if (!credential) fail("credential_required", 409);
  let catalog: Awaited<ReturnType<typeof businessModelCatalog>>;
  try { catalog = await businessModelCatalog(await listModels({ apiKey: credential.apiKey })); }
  catch { throw new BusinessError("credential_validation_failed", 502); }
  const model = catalog.models.find(item => item.id === submission.parameters.model && item.modality === submission.kind);
  if (!model) fail("model_unavailable", 400);
  assertBusinessGenerationAge(model, user);
  const policy = businessPromptReviewPolicy(submission.parameters.prompt, submission.parameters.negative_prompt, model.nsfw);
  if (policy.blocked) fail("prompt_blocked");
  const payload = await normalizedParameters(submission.kind, submission.parameters, model, user.id, account.id, credential);
  const reservation = await reserveGeneration(user, account, credential.id, submission, model, policy.category);
  if (reservation.duplicate) { assertBusinessGenerationAge(reservation.row, user); return reservation; }
  if (schedule) {
    schedule(async () => {
      try { await submitReservedGeneration(user, account, reservation.row, model, payload); }
      catch { await settleInterruptedSubmission(reservation.row, false); }
    });
    return reservation;
  }
  return { row: await submitReservedGeneration(user, account, reservation.row, model, payload), duplicate: false };
}

async function submitReservedGeneration(user: UserRow, account: BusinessAccount, row: BusinessGenerationRow, model: BusinessModel, payload: Record<string, unknown>) {
  // Recheck approval/revocation immediately before paid I/O, while pinning this job's original key version.
  const pinned = await getBusinessCredential(user.id, account.id, row.credential_id);
  if (!pinned) return updateGeneration(row, "failed", null, "credential_missing");
  // Use a stable local timestamp immediately before the paid POST. It measures
  // observed end-to-end completion, never a claim about provider inference time.
  const submittedAt = new Date().toISOString();
  const marked = await sql.query<BusinessGenerationRow>(`update business_generations set submitted_at=coalesce(submitted_at,$1::timestamptz),updated_at=now()
    where id=$2 and account_id=$3 and user_id=$4 and status='submitting' and submitted_at is null and not (${submissionExpiry}) returning *`,
    [submittedAt, row.id, row.account_id, row.user_id]);
  if (!marked.rows[0]) return getBusinessGeneration(user, account, row.id);
  row = marked.rows[0];
  let result: unknown;
  try {
    const options = { apiKey: pinned.apiKey, onRequestMetadata: async (metadata: { requestId: string | null; httpStatus: number }) => {
      row.provider_request_id = metadata.requestId; row.provider_http_status = metadata.httpStatus;
      row.provider_receipt_count = (row.provider_receipt_count ?? 0) + 1;
      row.provider_request_ids = [...new Set([...(row.provider_request_ids ?? []), ...(metadata.requestId ? [metadata.requestId] : [])])].slice(0, 3);
      // This is the HTTP request receipt, not the asynchronous generation task.
      // Preserve it even if JSON decoding or the model's own request fails.
      await sql.query(`update business_generations set provider_request_id=$1,provider_http_status=$2,
        provider_request_ids=$6::text[],provider_receipt_count=$7,updated_at=now()
        where id=$3 and account_id=$4 and user_id=$5`, [metadata.requestId, metadata.httpStatus, row.id, row.account_id, row.user_id,
        row.provider_request_ids, row.provider_receipt_count]);
    } };
    if (row.kind === "image") result = model.zImage ? await createBusinessImage(payload, options) : await createImage(payload as unknown as ImageGenerationRequest, options);
    else if (row.kind === "video") result = model.seedance || model.dedicatedVideo ? await createBusinessVideo(payload, options) : await createVideo(payload as unknown as VideoGenerationRequest, options);
    else result = await createChatCompletion(payload as unknown as Parameters<typeof createChatCompletion>[0], options);
  } catch (error) {
    const code = providerErrorCode(error);
    if (row.kind === "video" && code !== "outcome_unknown") return failVideo(row, error, code);
    return updateGeneration(row, code === "outcome_unknown" ? "unknown" : "failed", null, code);
  }
  if (!record(result)) return updateGeneration(row, "unknown", null, "outcome_unknown");
  if (row.kind !== "video" && isProviderContentPolicy(result.error)) {
    return updateGeneration(row, "failed", null, "provider_content_policy");
  }
  if (row.kind === "text") {
    const choice = Array.isArray(result.choices) ? result.choices[0] : null;
    const text = record(choice) && record(choice.message) && typeof choice.message.content === "string" ? choice.message.content.trim() : "";
    row = await updateGeneration(row, text ? "completed" : "failed", text ? { text } : null, text ? null : "result_missing");
  } else if (row.kind === "image") {
    // A successful HTTP receipt can still contain a structured provider error.
    const hasProviderError = record(result.error) ? Object.keys(result.error).length > 0
      : typeof result.error === "string" && result.error.trim().length > 0;
    if (hasProviderError) return updateGeneration(row, "failed", null,
      structuredProviderError(result.error) ?? "provider_failed");
    let rejectedSource = false;
    let malformedItem = false;
    const images = (Array.isArray(result.data) ? result.data : []).flatMap(image => {
      if (!record(image)) { malformedItem = true; return []; }
      const source = typeof image.url === "string" ? image.url.trim() : "";
      const base64 = typeof image.b64_json === "string" ? image.b64_json.replace(/\s/g, "") : "";
      // Do not let an empty or rejected URL hide a valid inline image.
      const candidates = [source, base64 ? `data:${sniffImageMimeFromBase64(base64)};base64,${base64}` : ""].filter(Boolean);
      const url = candidates.find(candidate => validSource(candidate, "image", row.model));
      if (!url && candidates.length) rejectedSource = true;
      if (!candidates.length) malformedItem = true;
      return url ? [{ url }] : [];
    }).slice(0, Number(payload.n ?? 1));
    if (!images.length) {
      const code = rejectedSource ? "image_source_rejected" : !Array.isArray(result.data) || malformedItem
        ? "image_response_invalid" : "image_result_missing";
      // Log classification and receipt only: never provider bodies, signed URLs, prompts or keys.
      console.warn("business_image_result_unavailable", { generationId: row.id, model: row.model,
        providerRequestId: row.provider_request_id, httpStatus: row.provider_http_status, code });
      return updateGeneration(row, "failed", null, code);
    }
    // Store the provider result before Blob I/O, then use the same lease as status lookups.
    await updateGeneration(row, "processing", null, null, { images });
    return getBusinessGeneration(user, account, row.id);
  } else {
    const url = videoUrl(result, row.model);
    const id = validProviderTaskId(result.id) ? result.id : null;
    const failure = terminalVideoError(result);
    if (failure) return failVideo(row, result.error, failure, id);
    if (url) {
      await updateGeneration(row, "processing", null, null, { videoUrl: url }, id);
      return getBusinessGeneration(user, account, row.id);
    }
    else if (id) row = await updateGeneration(row, "processing", null, null, null, id);
    else row = await updateGeneration(row, "unknown", null, "outcome_unknown");
  }
  return row;
}

function videoUrl(result: Record<string, unknown>, model: string) {
  const first = Array.isArray(result.data) ? result.data[0] : null;
  const candidates = [result.output_url, record(first) ? first.url : null];
  return candidates.find((value): value is string => typeof value === "string" && validSource(value, "video", model)) ?? null;
}

export async function listBusinessGenerations(user: UserRow, account: BusinessAccount) {
  const { rows } = await sql.query<BusinessGenerationRow>("select * from business_generations where account_id=$1 and user_id=$2 and ($3::boolean or nsfw=false) order by created_at desc limit 100", [account.id, user.id, isAdultVerified(user)]);
  return rows.map(publicBusinessGeneration);
}

export async function findBusinessSubmission(user: UserRow, account: BusinessAccount, requestId: string) {
  if (!UUID.test(requestId)) fail();
  const { rows } = await sql.query<BusinessGenerationRow>(`select * from business_generations
    where account_id=$1 and user_id=$2 and client_request_id=$3 and ($4::boolean or nsfw=false)`,
    [account.id, user.id, requestId, isAdultVerified(user)]);
  return rows[0] ? publicBusinessGeneration(rows[0]) : null;
}

/** Owner-only read. Reusing an editor draft must never poll or submit a provider job. */
export async function getBusinessGenerationReuse(user: UserRow, account: BusinessAccount, id: string) {
  if (!UUID.test(id)) fail("generation_not_found", 404);
  const owned = await sql.query<Pick<BusinessGenerationRow, "output" | "nsfw">>(
    "select jsonb_build_object('reuseInput',output->'reuseInput') as output,nsfw from business_generations where id=$1 and account_id=$2 and user_id=$3", [id, account.id, user.id]);
  const row = owned.rows[0];
  if (!row) fail("generation_not_found", 404);
  assertBusinessGenerationAge(row, user);
  const snapshot = row.output?.reuseInput;
  if (snapshot?.version !== 1) return null;

  const references = snapshot.references;
  const ids = (prefix: string) => references.filter(reference => reference.key.startsWith(prefix)).map(reference => reference.key.slice(prefix.length));
  const localIds = ids("local:").map(Number), uploadIds = ids("business:"), generatedIds = ids("generated:");
  const provider = references.filter(reference => reference.key.startsWith("provider:"));
  const [local, uploads, credential] = await Promise.all([
    localIds.length ? sql.query<AssetRow>("select id,user_id,url,pathname,content_type,size,filename,created_at from assets where user_id=$1 and id=any($2::bigint[])", [user.id, localIds]).then(({ rows }) => rows) : [],
    reusableBusinessUploads(user.id, account.id, uploadIds, references.some(reference => reference.key.startsWith("business:") && reference.type !== "image")),
    (provider.length || generatedIds.length) ? getBusinessCredential(user.id, account.id) : null,
  ]);
  const localByKey = new Map(local.filter(asset => asset.pathname.startsWith(assetPathPrefix(user.id)) &&
    (["image/png", "image/jpeg", "image/webp", "image/gif"].includes(asset.content_type) || !!wan3ReferenceVideoExtension(asset.content_type))).map(asset => [`local:${asset.id}`, toPublicAsset(asset)]));
  const uploadsByKey = new Map(uploads.map(asset => [`business:${asset.uploadId}`, asset]));
  const providerByKey = new Map<string, Awaited<ReturnType<typeof getBusinessProviderAsset>>>();
  async function verifyProviderAssets(apiKey: string) {
    // The active customer's key is the ownership proof, including after rotation.
    // Allow the last round of requests to finish within the route deadline.
    const deadline = Date.now() + 35_000;
    let next = 0;
    async function worker() {
      while (next < provider.length && Date.now() < deadline) {
        const reference = provider[next++];
        try {
          const asset = await getBusinessProviderAsset(reference.key.slice("provider:".length), { apiKey });
          if (asset.type === reference.type && asset.status === "active") providerByKey.set(reference.key, asset);
        } catch { /* A missing or inaccessible asset cannot be restored. */ }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, provider.length) }, worker));
  }
  const [generated] = credential ? await Promise.all([
    reusableBusinessGeneratedImageIds(user.id, account.id, credential.id, generatedIds, row.nsfw), verifyProviderAssets(credential.apiKey),
  ]) : [[]];
  const generatedSet = new Set(generated);
  const restored = references.map(({ key, type }) => {
    const localAsset = localByKey.get(key);
    if (localAsset && type === (wan3ReferenceVideoExtension(localAsset.contentType) ? "video" : "image"))
      return { key, source: "local" as const, id: localAsset.id, asset: localAsset };
    const upload = uploadsByKey.get(key);
    if (upload?.type === type) return { key, source: "upload" as const, asset: { id: upload.id, uploadId: upload.uploadId, name: upload.name, type: upload.type, status: upload.status, storageReady: upload.storageReady, registeredAssetId: upload.asset?.id } };
    const registered = providerByKey.get(key);
    if (registered) return { key, source: "provider" as const, asset: registered };
    const generatedId = key.startsWith("generated:") ? key.slice("generated:".length) : "";
    return generatedSet.has(generatedId) ? { key, source: "generated" as const, id: generatedId } : null;
  }).filter(reference => reference !== null);
  const missingReferences = references.length - restored.length;
  return { parameters: snapshot.parameters, references: restored, missingReferences,
    ...(!missingReferences && snapshot.editor ? { editor: snapshot.editor } : {}) };
}

export async function getBusinessGeneration(user: UserRow, account: BusinessAccount, id: string, recheck = false) {
  if (!UUID.test(id)) fail("generation_not_found", 404);
  const owned = await sql.query<BusinessGenerationRow>("select * from business_generations where id=$1 and account_id=$2 and user_id=$3", [id, account.id, user.id]);
  let row = owned.rows[0];
  if (!row) fail("generation_not_found", 404);
  assertBusinessGenerationAge(row, user);
  const ageSeconds = (Date.now() - new Date(row.submitted_at ?? row.created_at).getTime()) / 1000;
  if (row.status === "submitting") {
    return ageSeconds >= SUBMISSION_EXPIRY_SECONDS ? settleInterruptedSubmission(row, true) : row;
  }
  const recheckMissing = recheck && row.status === "failed" && row.error_code === "result_missing"
    && row.kind === "video" && row.nsfw && !!row.provider_task_id && isBusinessWan3SpicyModel(row.model);
  const recheckUnknown = recheck && row.status === "unknown" && Boolean(row.provider_output || row.provider_task_id);
  if (row.status !== "processing" && !recheckMissing && !recheckUnknown) return row;
  // One read-only reconciliation per job. Concurrent tabs cannot duplicate Blob uploads.
  const claimed = await sql.query<BusinessGenerationRow>(`update business_generations set reconcile_after=now()+interval '5 minutes'
    where id=$1 and account_id=$2 and user_id=$3
    and (status='processing' or ($4::boolean and status='failed' and error_code='result_missing' and provider_task_id is not null)
      or ($5::boolean and status='unknown' and (provider_task_id is not null or provider_output is not null)))
    and (reconcile_after is null or reconcile_after<now()) returning *`, [id, account.id, user.id, recheckMissing, recheckUnknown]);
  if (!claimed.rows[0]) return row;
  row = claimed.rows[0];
  const recovering = row.status === "failed";
  const stale = ageSeconds >= STATUS_MAX_UNAVAILABLE_SECONDS;
  try {
    if (row.provider_output && !recovering) {
      const needsKey = usesVideoContentEndpoint(row.model) && row.provider_task_id &&
        row.provider_output.videoUrl === veoContentUrl(row.provider_task_id);
      const key = needsKey ? await getBusinessCredential(user.id, account.id, row.credential_id) : null;
      if (needsKey && !key) return await updateGeneration(row, "failed", null, "credential_missing");
      const saved = await finishMedia(row, row.provider_output, key?.apiKey);
      return saved.status === "processing" && stale ? await updateGeneration(saved, "unknown", null, "storage_unavailable") : saved;
    }
    if (row.kind !== "video" || !row.provider_task_id) {
      return ageSeconds >= STATUS_GRACE_SECONDS ? await updateGeneration(row, "unknown", null, "outcome_unknown") : row;
    }
    const credential = await getBusinessCredential(user.id, account.id, row.credential_id);
    if (!credential) return recovering ? row : await updateGeneration(row, "failed", null, "credential_missing");
    let result: unknown;
    try { result = await getVideoStatus(row.provider_task_id, { apiKey: credential.apiKey }); }
    catch (error) {
      const code = providerErrorCode(error);
      if (code === "provider_content_policy" || code === "provider_unauthorized" || (code === "provider_invalid_input" && seedanceProblem(row,error))) return await failVideo(row, error, code);
      const missingTask = error instanceof SirayaApiError && [400, 404, 410].includes(error.status);
      if (!recovering && (stale || missingTask && ageSeconds >= STATUS_GRACE_SECONDS)) {
        return await updateGeneration(row, "unknown", null, "outcome_unknown");
      }
      return row; // Read-only lookup may be retried, never resubmit the paid POST.
    }
    if (!record(result)) return stale && !recovering ? await updateGeneration(row, "unknown", null, "outcome_unknown") : row;
    const status = typeof result.status === "string" ? result.status.toLowerCase() : "";
    const completed = ["completed", "succeeded", "success"].includes(status);
    const url = videoUrl(result, row.model) ?? (completed && usesVideoContentEndpoint(row.model) ? veoContentUrl(row.provider_task_id) : null);
    const failure = terminalVideoError(result);
    if (failure) row = await failVideo(row, result.error, failure);
    else if (url && (completed || !recovering)) {
      // Recover the same provider result if storing the video is interrupted.
      row = await updateGeneration(row, "processing", null, null, { videoUrl: url });
      row = await finishMedia(row, { videoUrl: url }, credential.apiKey);
    }
    else if (completed) row = await updateGeneration(row, "failed", null, "result_missing");
    else if (providerStillProcessing.has(status) && row.status === "unknown") row = await updateGeneration(row, "processing", null, null);
    else if (stale && !recovering && !providerStillProcessing.has(status)) row = await updateGeneration(row, "unknown", null, "outcome_unknown");
    return row;
  } finally { await sql.query("update business_generations set reconcile_after=null where id=$1 and account_id=$2 and user_id=$3", [id, account.id, user.id]); }
}
