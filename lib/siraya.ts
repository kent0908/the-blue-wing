import { randomUUID } from "node:crypto";
import { monitoredModelFetch } from "./modelMonitoring";
import { applyWatermarkDefaults } from "./watermark";
import { wanVideoPayload } from "./wanVideo";
import { klingVideoPayload } from "./klingVideo";
import { minimaxVideoPayload } from "./minimaxVideo";

/**
 * SIRAYA Model Router client (server-side only).
 *
 * Docs used to build this integration:
 *   https://docs.siraya.ai/docs/api-reference/authentication/
 *   https://docs.siraya.ai/docs/overview/quickstart/text/
 *   https://docs.siraya.ai/docs/api-reference/llm-model-api/overview/
 *   https://docs.siraya.ai/docs/api-reference/models-api/list-all-models/
 *   https://docs.siraya.ai/docs/api-reference/generative-model-api/text-to-image/
 *   https://docs.siraya.ai/docs/api-reference/generative-model-api/text-to-video/
 *   https://docs.siraya.ai/docs/api-reference/errors-code/
 *
 * Base URL: https://llm.siraya.ai/v1
 * Auth: Authorization: Bearer <SIRAYA_API_KEY>
 *
 * This file never runs in the browser — every export here is imported only
 * from route handlers under app/api/**, so the API key never reaches the
 * client bundle.
 */

const SIRAYA_BASE_URL = process.env.SIRAYA_BASE_URL || "https://llm.siraya.ai/v1";

export interface SirayaRequestMetadata { requestId: string | null; httpStatus: number }
/** Server-only, per-call credentials. Supplying these never enables platform-key fallback. */
export interface SirayaCredentials {
  apiKey: string;
  /** Transport metadata only; never a response body, task ID, key or provider prose. */
  onRequestMetadata?: (metadata: SirayaRequestMetadata) => void | Promise<void>;
}

export class SirayaConfigError extends Error {}

export class SirayaApiError extends Error {
  status: number;
  type?: string;
  code?: string | number;

  constructor(status: number, message: string, type?: string, code?: string | number) {
    super(message);
    this.status = status;
    this.type = type;
    this.code = code;
  }
}

/** Only explicit billing rejections may replay a paid POST on the backup key. */
function isCreditExhausted(error: SirayaApiError): boolean {
  if (![400, 402, 403, 429].includes(error.status)) return false;
  if (error.status === 402) return true;
  const identifiers = [error.code, error.type].map(value => String(value ?? "").toLowerCase());
  if (identifiers.some(value => /^(insufficient_quota|insufficient_balance|insufficient_credits|credit_balance_too_low|quota_exceeded|quota_exhausted|balance_not_enough|account_balance_insufficient)$/.test(value))) return true;
  return /(?:insufficient|not enough) (?:account )?(?:balance|credits?|funds)|(?:balance|credits?) (?:is |are )?(?:insufficient|exhausted|too low)|(?:余额|餘額|额度|額度|点数|點數)不足/i.test(error.message);
}

async function responseError(res: Response): Promise<SirayaApiError> {
  let message = `SIRAYA request failed with status ${res.status}`;
  let type: string | undefined;
  let code: string | number | undefined;
  try {
    const body = await res.json();
    if (body?.error) {
      message = typeof body.error.message === "string" ? body.error.message : message;
      type = body.error.type;
      code = body.error.code;
    }
  } catch { /* Preserve the HTTP status for non-JSON errors. */ }
  return new SirayaApiError(res.status, message, type, code);
}

/** Each request starts with Key 1; no shared mutable credential selection. */
async function sirayaFetch(path: string, init: RequestInit = {}, credentials?: SirayaCredentials): Promise<Response> {
  const byok = credentials !== undefined;
  if (byok && (typeof credentials?.apiKey !== "string" || !/^sk-[A-Za-z0-9_-]{8,252}$/.test(credentials.apiKey.trim()))) {
    throw new SirayaConfigError("Invalid business provider credentials.");
  }
  const keys = byok ? [credentials!.apiKey.trim()] : [...new Set([process.env.SIRAYA_API_KEY, process.env.SIRAYA_API_KEY_2]
    .map(key => key?.trim()).filter((key): key is string => Boolean(key)))];
  if (!keys.length) throw new SirayaConfigError("SIRAYA API key is not configured.");
  const isVideoLookup = init.method === "GET" && path.startsWith("/videos/");
  let model: string | undefined;
  if (init.method === "POST" && typeof init.body === "string") {
    try { const body = JSON.parse(init.body); if (typeof body.model === "string") model = body.model; } catch { /* Existing upstream validation remains authoritative. */ }
  }
  const requestId = randomUUID();
  for (let index = 0; index < keys.length; index++) {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${keys[index]}`);
    headers.set("Content-Type", "application/json");
    // Network errors and accepted streaming responses are never replayed.
    // Business requests use a fixed provider origin and their own request history.
    // They must never be attributed to the platform's cost ledger or backup key.
    const baseUrl = byok ? "https://llm.siraya.ai/v1" : SIRAYA_BASE_URL;
    const requestInit = { ...init, headers, ...(byok && !init.signal ? { signal: AbortSignal.timeout(init.method === "GET" ? 30_000 : path.startsWith("/images/") ? 240_000 : 45_000) } : {}) };
    const res = model && !byok
      ? await monitoredModelFetch(`${baseUrl}${path}`, requestInit, {model, provider:"siraya", requestId, attempt:index+1, keySlot:keys[index] === process.env.SIRAYA_API_KEY?.trim() ? "primary" : "backup"})
      : await fetch(`${baseUrl}${path}`, requestInit);
    if (byok && init.method === "POST" && credentials?.onRequestMetadata) {
      const upstreamId = res.headers.get("x-request-id");
      const providerRequestId = upstreamId && /^[A-Za-z0-9_.:-]{1,160}$/.test(upstreamId) && !/^(?:sk|csk)-/i.test(upstreamId) ? upstreamId : null;
      // A receipt failure must not discard an accepted result or replay a paid POST.
      // The caller keeps the metadata in its durable generation update as well.
      try { await credentials.onRequestMetadata({ requestId: providerRequestId, httpStatus: res.status }); } catch { /* Caller reconciliation retains the generation result. */ }
    }
    if (res.ok) return res;
    const error = await responseError(res);
    const canReplay = init.body == null || typeof init.body === "string";
    // Jobs may belong to the other API key. Read-only lookup can try that key
    // when the primary cannot access the job; this never creates another job.
    const lookupDenied = isVideoLookup && [401, 403, 404].includes(error.status);
    if (index + 1 < keys.length && canReplay && (isCreditExhausted(error) || lookupDenied)) continue;
    throw error;
  }
  throw new SirayaConfigError("SIRAYA API key is not configured.");
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  /** override the default below; reasoning is off unless a caller asks for it */
  reasoning_effort?: "none" | "minimal" | "low" | "medium" | "high";
}

/**
 * Reasoning is OFF by default for chat, because its tokens come out of the
 * SAME max_tokens budget as the reply and are spent FIRST. Measured on the
 * live gateway 2026-09-26 with an ordinary companion-length prompt:
 *
 *   gemini-3.8-flash  baseline: 285 reasoning tokens, finish_reason "length",
 *                               a 15-character reply — truncated to junk
 *                     none:     0 reasoning, finish "stop", 138 characters
 *   deepseek-v4.1-flash  168 -> 0 reasoning, 237 -> 62 output tokens
 *   gpt-5.4-mini          59 -> 0 reasoning, 167 -> 79 output tokens
 *
 * Reproduced end to end against production the same day: a max_tokens=60
 * request returned HTTP 200 with an empty reply (the charge was correctly
 * refunded, but the user got nothing). Companion chat runs at 700, which
 * makes the same failure rarer, not impossible.
 *
 * All four curated text models accept the parameter with HTTP 200, and most
 * models that do not recognise it drop it silently (verified: enable_thinking
 * and thinking_budget). But NOT all: a 2026-09-27 sweep of all 80 text models
 * in the catalogue found 7 that reject it outright with HTTP 400 and answer
 * normally without it — gemini-2.5-pro ("does not support setting
 * thinking_budget to 0"), grok-4.5, gpt-5.4-pro, gpt-6-astra and the three
 * gpt-5.1-codex variants ("'none' is not supported"). None of them is in
 * today's menu, but an admin adding one, or a companion row pointing at one,
 * would break every chat turn on that model. chatBody therefore drops the
 * default and retries once. A caller that genuinely wants deliberation
 * passes its own reasoning_effort, which is never retried away.
 */
const CHAT_DEFAULTS = { reasoning_effort: "none" } as const;

/**
 * Hard ceiling on a chat round trip, below every caller's maxDuration.
 *
 * Without it a slow provider outlives the function: the platform kills the
 * request mid-await, so paidCall's catch never runs and the reserved charge
 * is never refunded — the user pays for a reply they never get. Measured on
 * the live gateway 2026-09-26, gemini-3.8-flash answered the SAME prompt in
 * 3.1s, 146s and 299s on three consecutive tries (the others were all under
 * 3.5s), and one production call took 51.7s. An abort lands inside the try,
 * which refunds. Image and video keep their own longer budgets; this is
 * chat-only on purpose.
 */
const CHAT_TIMEOUT_MS = 45_000;

/**
 * A 400 that is about the reasoning default — the only case worth retrying.
 *
 * The three upstream shapes seen in the 2026-09-27 sweep word it differently,
 * and OpenAI's never names the parameter at all:
 *   grok-4.5      "This model does not support `reasoning_effort` value `none`."
 *   gemini-2.5-pro "The model does not support setting thinking_budget to 0."
 *   gpt-5.4-pro   "Unsupported value: 'none' is not supported with the ... model."
 * Hence matching the rejected value too. A 400 about anything else (a
 * malformed body) still throws on the first try.
 */
export function rejectsReasoningDefault(error: unknown, body: ChatCompletionRequest): boolean {
  if (body.reasoning_effort !== undefined) return false; // the caller asked for it; don't silently change the request
  if (!(error instanceof SirayaApiError) || error.status !== 400) return false;
  return /reasoning|thinking|['"`]none['"`]/i.test(error.message);
}

/**
 * One deadline for the whole call, retry included.
 *
 * Giving each attempt its own AbortSignal.timeout(CHAT_TIMEOUT_MS) let a
 * retried call run for 90s against a 60s maxDuration — which is exactly the
 * stranded-charge failure CHAT_TIMEOUT_MS exists to prevent, reintroduced by
 * the retry. The remaining budget is shared instead, and a first attempt that
 * spends it all leaves nothing for a second (rejectsReasoningDefault only
 * matches a fast 400 anyway, never a timeout).
 */
function chatDeadline() {
  const until = Date.now() + CHAT_TIMEOUT_MS;
  return () => AbortSignal.timeout(Math.max(1, until - Date.now()));
}

/** POST /chat/completions (non-streaming). */
export async function createChatCompletion(body: ChatCompletionRequest, credentials?: SirayaCredentials) {
  const remaining = chatDeadline();
  const send = (extra: object) => sirayaFetch("/chat/completions", {
    method: "POST",
    signal: remaining(),
    body: JSON.stringify({ ...extra, ...body, stream: false }),
  }, credentials);
  try {
    const res = await send(CHAT_DEFAULTS);
    return res.json();
  } catch (error) {
    if (!rejectsReasoningDefault(error, body)) throw error;
    const res = await send({});
    return res.json();
  }
}

/** POST /chat/completions (streaming) — returns the raw Response so the
 *  route handler can pipe the SSE stream straight through to the client. */
export async function createChatCompletionStream(body: ChatCompletionRequest, credentials?: SirayaCredentials) {
  const remaining = chatDeadline();
  const send = (extra: object) => sirayaFetch("/chat/completions", {
    method: "POST",
    signal: remaining(),
    body: JSON.stringify({ ...extra, ...body, stream: true, stream_options: { include_usage: true } }),
  }, credentials);
  try {
    return await send(CHAT_DEFAULTS);
  } catch (error) {
    if (!rejectsReasoningDefault(error, body)) throw error;
    return send({});
  }
}

/** GET /models */
export async function listModels(credentials?: SirayaCredentials) {
  const res = await sirayaFetch("/models", { method: "GET" }, credentials);
  return res.json();
}

export interface ImageGenerationRequest {
  layer_decomposition?: boolean;
  output_format?: "png" | "jpeg";
  model: string;
  prompt: string;
  /**
   * Reference image(s) for image-to-image. The field is `image` (not
   * `image_urls`) and DOES accept an array — verified empirically: sending
   * two distinct reference images produced an output combining both. Each
   * entry is a URL or a base64 data URL.
   */
  image?: string | string[];
  n?: number;
  size?: string;
  quality?: string;
  style?: string;
  response_format?: "b64_json" | "url";
  negative_prompt?: string;
  seed?: number;
  /** GPT-Image: transparent | opaque | auto */
  background?: string;
  /** GPT-Image: 0-100, jpeg/webp only */
  output_compression?: number;
  moderation?: string;
  /**
   * Seedream: adds a visible "AI generated" watermark when true. Docs claim
   * default false, but real output shows one unless this is explicitly sent
   * — verified empirically. We always send `false`.
   */
  watermark?: boolean;
  /** model-specific passthrough */
  extra_body?: Record<string, unknown>;
}

/** POST /images/generations */
export async function createImage(body: ImageGenerationRequest, credentials?: SirayaCredentials) {
  if (/^kling-image-4\.0(?:-long)?$/.test(body.model)) {
    const long = body.model.endsWith("-long");
    const res = await sirayaFetch("/images/generations", { method: "POST", body: JSON.stringify({
      model: body.model, prompt: body.prompt, n: 1, image: body.image,
      resolution: (body.size ?? (long ? "1K" : "2K")).toLowerCase(),
      ...(long ? {skill: "webpage"} : {aspect_ratio: "1:1"}),
    }) }, credentials);
    return res.json();
  }
  // GPT reference inputs use edits; generations does not accept image inputs.
  if (/^(?:(?:SIRAYA|NSFW)-)*gpt-image-/i.test(body.model) && body.image) {
    const { image, ...settings } = body;
    delete settings.response_format;
    return createImageEdit({
      ...settings,
      image_urls: Array.isArray(image) ? image : [image],
    }, credentials);
  }
  const res = await sirayaFetch("/images/generations", {
    method: "POST",
    body: JSON.stringify(applyWatermarkDefaults(body, "image")),
  }, credentials);
  return res.json();
}

/** Exact synchronous image envelope for reviewed BYOK-only models. */
export async function createBusinessImage(body: Record<string, unknown>, credentials: SirayaCredentials) {
  if (credentials === undefined) throw new SirayaConfigError();
  const res = await sirayaFetch("/images/generations", { method: "POST", body: JSON.stringify(body) }, credentials);
  return res.json();
}

/**
 * A genuinely separate endpoint from /images/generations — verified live
 * on 2026-09-06: SIRAYA-Dola-Seedream-5.0-pro accepts real image_urls (http
 * or base64 data URL) plus an optional mask_url and returns a real edited
 * image (b64_json), both with and without a mask. `output_format` here
 * only accepts "png"/"jpeg" — "url" (the default elsewhere in this app)
 * gets rejected outright, so this always requests png.
 */
export interface ImageEditRequest {
  model: string;
  prompt: string;
  /** URL(s) or base64 data URL(s) of the source image(s) to edit */
  image_urls: string[];
  /** URL or base64 data URL — transparent/white marks the region to edit, per SIRAYA's own docs */
  mask_url?: string;
  n?: number;
  size?: string;
  quality?: string;
  background?: string;
  output_compression?: number;
  moderation?: string;
  output_format?: "png" | "jpeg";
  /**
   * Same Seedream "AI generated" watermark quirk as /images/generations
   * (see ImageGenerationRequest) — but for THIS endpoint specifically, the
   * top-level `watermark` field (what /images/generations uses) does
   * nothing at all: verified live (2026-09-06) with three separate variants
   * (`watermark:false`, `water_mark:false`, and simply omitting it) all
   * producing an identical visible badge. `extra_body.watermark:false` is
   * what actually suppresses it for /images/edits — confirmed by a matched
   * pair of otherwise-identical requests, badge present without it, gone
   * with it.
   */
  extra_body?: { watermark?: boolean };
}

/** POST /images/edits */
export async function createImageEdit(body: ImageEditRequest, credentials?: SirayaCredentials) {
  const res = await sirayaFetch("/images/edits", {
    method: "POST",
    body: JSON.stringify({ ...applyWatermarkDefaults(body, "imageEdit"), output_format: credentials ? body.output_format ?? "png" : "png" }),
  }, credentials);
  return res.json();
}

export interface VideoInputReference {
  type: "image" | "video" | "audio";
  url: string;
  role?: "reference_image" | "reference_video" | "reference_audio";
}

export interface VideoGenerationRequest {
  model: string;
  prompt: string;
  seconds?: number;
  resolution?: "480p" | "720p" | "768p" | "1080p" | "2k" | "4k";
  aspect_ratio?: string;
  generate_audio?: boolean;
  prompt_extend?: boolean;
  negative_prompt?: string;
  seed?: number;
  async?: boolean;
  frame_images?: { frame_type: "first_frame" | "last_frame"; image_url: string }[];
  output_format?: "mp4" | "mov";
  /**
   * Multi-reference materials (image/video/audio) for models that support
   * subject/style/scene references — Seedance family. Verified empirically:
   * SIRAYA validates each entry's `url` (rejects images under ~300px) before
   * accepting the job, and accepts both plain URLs and base64 data URLs.
   * SIRAYA documents role values reference_image/reference_video/reference_audio.
   */
  input_references?: VideoInputReference[];
  /**
   * Model-specific passthrough. `camera_fixed` (boolean) is real — verified
   * empirically — but only valid in image-to-video (i.e. with a reference
   * attached); sending it in pure text-to-video is rejected. NOT universal
   * within Seedance, though: verified live (2026-09-07) that the 2.0-mini
   * line rejects it the OTHER way — "the specified parameter camera_fixed is
   * not supported for model dreamina-seedance-2-0-mini in r2v, must be
   * empty" — i.e. for that specific model it's invalid precisely when a
   * reference IS attached. lib/characterIdleVideo.ts doesn't send it at all
   * for this reason; a future caller wanting it for OTHER Seedance versions
   * should still verify per-model before relying on this comment's older
   * claim. `watermark` (boolean) is also real for Seedance — verified
   * empirically by generating the same clip with both values and comparing
   * frames: the "AI generated" badge only appears when true. We always send
   * one explicitly (default false) — see app/api/videos/route.ts.
   */
  extra_body?: Record<string, unknown>;
}

/** Fixed-duration retail requests already reconstructed by the reviewed adapter. */
export async function createStudioVideo(payload: Record<string, unknown>) {
  const res = await sirayaFetch("/videos/generations", { method: "POST", body: JSON.stringify(payload) });
  return res.json();
}

/** POST /videos/generations */
export async function createVideo(body: VideoGenerationRequest, credentials?: SirayaCredentials) {
  const res = await sirayaFetch("/videos/generations", {
    method: "POST",
    body: JSON.stringify(minimaxVideoPayload(klingVideoPayload(wanVideoPayload(applyWatermarkDefaults(body, "video"))))),
  }, credentials);
  return res.json();
}

/** Reviewed BYOK builders already emit their provider's exact wire contract.
 * An explicit customer credential is mandatory; C-end adapters stay separate.
 */
export async function createBusinessVideo(body: Record<string, unknown>, credentials: SirayaCredentials) {
  if (credentials === undefined) throw new SirayaConfigError();
  const res = await sirayaFetch("/videos/generations", { method: "POST", body: JSON.stringify(body) }, credentials);
  return res.json();
}

/** Draft finalization deliberately omits every parameter inherited from the native draft task. */
export async function createVideoFromDraft(body: ReturnType<typeof import("./seedanceDraftRules").buildDraftFinalPayload>, credentials?: SirayaCredentials) {
  const res = await sirayaFetch("/videos/generations", { method: "POST", body: JSON.stringify(body) }, credentials);
  return res.json();
}

/** Authenticated download for an owner-checked, completed job. */
export async function getStudioVideoContent(id: string) {
  if (!/^[a-zA-Z0-9_-]{1,2000}$/.test(id)) throw new Error("Invalid video ID");
  return sirayaFetch(`/videos/${id}/content`, {
    method: "GET", redirect: "error", signal: AbortSignal.timeout(120_000),
  });
}

export async function getVideoStatus(id: string, credentials?: SirayaCredentials) {
  const res = await sirayaFetch(`/videos/${encodeURIComponent(id)}`, { method: "GET" }, credentials);
  return res.json();
}
