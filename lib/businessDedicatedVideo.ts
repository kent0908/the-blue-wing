/** Dedicated BYOK video contracts; deliberately independent of C-end billing and adapters.
 * Sources checked 2026-10-20:
 * https://docs.siraya.ai/docs/api-reference/generative-model-api/image-to-video/wan/
 * https://docs.siraya.ai/docs/api-reference/generative-model-api/text-to-video/wan/
 * https://docs.siraya.ai/docs/api-reference/generative-model-api/text-to-video/happyhorse/
 * https://help.aliyun.com/zh/model-studio/wan2-7-r2v
 * Both families use POST /v1/videos/generations and GET /v1/videos/{id}.
 * This module performs no fetch. Its references MUST come from the caller's
 * account-scoped resolver, never from client-provided media URLs.
 */
export type BusinessDedicatedVideoMode = "freestyle" | "text-to-video" | "image-to-video" | "first-last-frame" | "subject-reference" | "video-edit" | "video-extend";
export interface BusinessDedicatedVideoCapability {
  family: "wan2.2" | "wan2.7" | "wan3.0" | "happyhorse" | "happywan" | "kling4.5" | "magi2" | "omni";
  capability: "text-to-video" | "image-to-video" | "subject-reference" | "video-edit";
  resolutions: string[];
  minSeconds: number;
  maxSeconds: number;
  defaultSeconds: number;
  secondsOptions?: number[];
  defaultResolution?: string;
  promptExtendSurcharged?: boolean;
  acceptsReferenceOrder?: boolean;
  supportsPersonalReferences?: boolean;
  autoDuration?: boolean;
  sourceDuration: boolean;
  aspectRatios: string[];
  aspectRatioFromSource: boolean;
  maxReferenceImages: number;
  maxReferenceVideos: number;
  maxReferenceAudio: number;
  supportsAudio: boolean;
  modes: BusinessDedicatedVideoMode[];
  promptMaxChars: number;
  /** The router also caps all prompts at 5000 characters; CJK text has a 2500-character limit. */
  cjkPromptMaxChars?: number;
  referenceImageRules?: { minSide: number; maxBytes: number; mimeTypes: string[]; minAspectRatio?: number; maxAspectRatio?: number; opaquePng?: boolean };
}
const STANDARD_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"];
const HAPPY_RATIOS = [...STANDARD_RATIOS, "4:5", "5:4", "9:21"];
// Exact SIRAYA grants. Do not infer new tiers or fall back to a non-adult model.
export const HAPPYWAN_MODELS = ["happywan", "happywan-prime", "happywan-spicy", "happywan-prime-spicy"] as const;
export function isHappyWanModel(id: string) {
  return HAPPYWAN_MODELS.some(model => model === id);
}
export function getBusinessDedicatedVideoCapability(model: string | null | undefined): BusinessDedicatedVideoCapability | undefined {
  const id = model ?? "";
  // SIRAYA text-to-video/kling and text-to-video/magi-2, 2026-12-21.
  if (id === "gemini-omni-1.1-flash-preview") return {
    family: "omni", capability: "text-to-video", resolutions: ["720p","1080p","4k"], defaultResolution: "720p",
    minSeconds: 3, maxSeconds: 10, defaultSeconds: 10, sourceDuration: false, aspectRatioFromSource: false,
    aspectRatios: ["16:9","9:16"], supportsAudio: true, promptMaxChars: 12000,
    maxReferenceImages: 10, maxReferenceVideos: 0, maxReferenceAudio: 0,
    modes: ["text-to-video", "image-to-video", "first-last-frame", "subject-reference"],
  };
  if (id === "kling-4.5-preview" || id === "magi-2") {
    const magi = id === "magi-2";
    return {
      family: magi ? "magi2" : "kling4.5", capability: "text-to-video",
      resolutions: magi ? ["1080p"] : ["1080p", "480p"], defaultResolution: "1080p",
      minSeconds: magi ? 4 : 3, maxSeconds: magi ? 30 : 45, defaultSeconds: 5,
      autoDuration: magi, sourceDuration: false, aspectRatioFromSource: false,
      aspectRatios: [...STANDARD_RATIOS, "adaptive"], supportsAudio: true,
      maxReferenceImages: magi ? 10 : 2, maxReferenceVideos: magi ? 5 : 0, maxReferenceAudio: magi ? 5 : 0,
      acceptsReferenceOrder: true, supportsPersonalReferences: magi, promptMaxChars: magi ? 12000 : 2500,
      modes: magi ? ["text-to-video", "image-to-video", "first-last-frame", "subject-reference"]
        : ["text-to-video", "image-to-video", "first-last-frame"],
      // Both business image resolvers require an inclusive cap strictly below 30 MiB.
      ...(!magi && { referenceImageRules: { minSide: 300, maxBytes: 30 * 1024 * 1024 - 1,
        mimeTypes: ["image/jpeg", "image/png"], minAspectRatio: 0.4, maxAspectRatio: 2.5 } }),
    };
  }
  if (isHappyWanModel(id)) return {
    family: "happywan", capability: "text-to-video", resolutions: ["480p", "720p", "1080p"], defaultResolution: "1080p",
    minSeconds: 2, maxSeconds: 45, defaultSeconds: 5, autoDuration: true, sourceDuration: false,
    aspectRatios: ["adaptive", ...STANDARD_RATIOS], aspectRatioFromSource: false,
    // Match the capacities of the studio's original-image, video and audio resolvers.
    maxReferenceImages: 16, maxReferenceVideos: 5, maxReferenceAudio: 5, acceptsReferenceOrder: true,
    supportsPersonalReferences: true, supportsAudio: true, promptMaxChars: 12000,
    modes: ["text-to-video", "image-to-video", "first-last-frame", "subject-reference", "video-edit", "video-extend"],
    referenceImageRules: { minSide: 240, maxBytes: 20 * 1024 * 1024, mimeTypes: ["image/jpeg", "image/png", "image/webp"], minAspectRatio: 1/8, maxAspectRatio: 8, opaquePng: true },
  };
  if (id === "wan2.2-i2v-spicy" || id === "wan2.7-i2v-spicy") {
    const wan22 = id === "wan2.2-i2v-spicy";
    return {
      family: wan22 ? "wan2.2" : "wan2.7",
      capability: "image-to-video",
      resolutions: wan22 ? ["480p", "720p"] : ["720p", "1080p"],
      defaultResolution: wan22 ? "480p" : "1080p",
      minSeconds: wan22 ? 5 : 2,
      maxSeconds: wan22 ? 8 : 15,
      defaultSeconds: 5,
      ...(wan22 ? { secondsOptions: [5, 8], promptExtendSurcharged: true } : {}),
      acceptsReferenceOrder: true,
      supportsPersonalReferences: true,
      sourceDuration: false,
      aspectRatios: [...STANDARD_RATIOS],
      aspectRatioFromSource: true,
      maxReferenceImages: 2,
      // The BYOK source resolvers verify raster images. Audio/clip inputs need
      // a separate owned-source resolver before they can be offered here.
      maxReferenceVideos: 0,
      maxReferenceAudio: 0,
      supportsAudio: !wan22,
      modes: ["freestyle", "image-to-video", "first-last-frame"],
      promptMaxChars: 12000,
      ...(wan22 ? { referenceImageRules: {
        minSide: 240, maxBytes: 20 * 1024 * 1024, mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        minAspectRatio: 1 / 8, maxAspectRatio: 8, opaquePng: true,
      } } : {}),
    };
  }
  const wan = /^wan2\.7-(t2v|i2v|r2v|videoedit)$/.exec(id);
  const happy = /^happyhorse-1\.(0|1)-(t2v|i2v|r2v|video-edit)$/.exec(id);
  if (!wan && !happy) return undefined;
  // SIRAYA explicitly documents no HappyHorse 1.1 editing model.
  if (happy?.[1] === "1" && happy[2] === "video-edit") return undefined;
  const suffix = wan?.[1] ?? happy![2];
  const capability = suffix === "t2v" ? "text-to-video" : suffix === "i2v" ? "image-to-video" : suffix === "r2v" ? "subject-reference" : "video-edit";
  const editing = capability === "video-edit";
  const supportsPersonalReferences = !!wan && (capability === "image-to-video" || capability === "subject-reference");
  const modes: BusinessDedicatedVideoMode[] = ["freestyle", capability];
  if (wan && capability === "image-to-video") modes.push("first-last-frame", "video-extend");
  return {
    family: wan ? "wan2.7" : "happyhorse", capability,
    resolutions: happy?.[1] === "1" ? ["480p", "720p", "1080p"] : ["720p", "1080p"],
    minSeconds: wan ? 2 : 3, maxSeconds: wan && editing ? 10 : 15,
    defaultSeconds: editing && wan ? 0 : 5, sourceDuration: editing,
    ...(supportsPersonalReferences ? { supportsPersonalReferences, acceptsReferenceOrder: true } : {}),
    aspectRatios: [...(wan ? STANDARD_RATIOS : HAPPY_RATIOS)],
    aspectRatioFromSource: editing || capability === "image-to-video",
    // Native Wan 2.7 allows five materials. SIRAYA only publishes image
    // reference roles for its r2v model, so video-r2v is not guessed here.
    maxReferenceImages: capability === "subject-reference" ? wan ? 5 : 9 : capability === "image-to-video" ? wan ? 2 : 1 : editing && happy ? 5 : 0,
    maxReferenceVideos: editing || (wan && capability === "image-to-video") ? 1 : 0,
    maxReferenceAudio: wan && ["text-to-video", "image-to-video"].includes(capability) ? 1 : 0,
    supportsAudio: !!wan, modes, promptMaxChars: happy ? 5000 : 12000,
    ...(happy ? { cjkPromptMaxChars: 2500, referenceImageRules: { minSide: 400, maxBytes: 20 * 1024 * 1024, mimeTypes: ["image/jpeg", "image/png", "image/webp"] } } : {}),
  };
}
export interface ResolvedBusinessDedicatedVideoReference {
  type: "image" | "video" | "audio";
  url: string;
  /** Only set by an account-scoped server resolver, paired to a reference image. */
  voiceUrl?: string;
}
export class BusinessDedicatedVideoParameterError extends Error {
  readonly code = "invalid_parameters";
  constructor() { super("Video parameters are incompatible with this model."); }
}
function bad(): never { throw new BusinessDedicatedVideoParameterError(); }
const DATA_KEYS = ["assetIds", "businessAssetIds", "providerAssets", "referenceOrder", "mode"];
const COMMON_KEYS = ["model", "prompt", "seconds", "resolution", "aspect_ratio", "seed", "watermark"];
function validResolvedUrl(value: unknown, type: string): boolean {
  if (typeof value !== "string" || !value || value.length > 30 * 1024 * 1024) return false;
  // asset:// is the Seedance trusted-asset contract, not a published Wan or
  // HappyHorse input URL. Resolve an owned upload to its private HTTPS grant.
  if (type === "image" && /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=\r\n]+$/.test(value)) return true;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }
  catch { return false; }
}

/** Counts/types are checked before the caller reads any private bytes or reserves a job. */
export function assertBusinessDedicatedVideoReferences(caps: BusinessDedicatedVideoCapability, mode: BusinessDedicatedVideoMode, refs: readonly { type: string; voiceUrl?: string }[]): void {
  if (!caps.modes.includes(mode) || refs.length > 10) bad();
  const images = refs.filter(ref => ref.type === "image").length;
  const videos = refs.filter(ref => ref.type === "video").length;
  const audio = refs.filter(ref => ref.type === "audio").length;
  if (images + videos + audio !== refs.length || images > caps.maxReferenceImages || videos > caps.maxReferenceVideos || audio > caps.maxReferenceAudio) bad();
  if (refs.some(ref => ref.voiceUrl !== undefined && !(caps.family === "wan2.7" && caps.capability === "subject-reference" && ref.type === "image"))) bad();
  if (caps.capability === "text-to-video" && (images || videos)) bad();
  if (caps.capability === "subject-reference" && (!images || videos || audio)) bad();
  if (caps.capability === "video-edit" && (videos !== 1 || audio)) bad();
  if (caps.capability === "image-to-video") {
    if (caps.family === "happyhorse" && (images !== 1 || videos || audio)) bad();
    if (caps.family === "wan2.2" &&
      (!images || mode === "image-to-video" && images !== 1 || mode === "first-last-frame" && images !== 2)) bad();
    if (caps.family === "wan2.7") {
      if (videos ? images || audio : !images) bad();
      // Driving audio is documented with a first frame, not with a last frame.
      if (audio && images !== 1) bad();
      if (mode === "first-last-frame" && (images !== 2 || videos || audio)) bad();
      if (mode === "video-extend" && (videos !== 1 || images || audio)) bad();
      if (mode === "image-to-video" && (images !== 1 || videos)) bad();
    }
  }
}

/** Strict reconstruction is intentional: no client URL, passthrough, callback or
 * unknown provider control can bypass the caller's ownership and age checks.
 * UI resolutions remain lowercase; Wan 2.7 and HappyHorse need uppercase on wire.
 */
export function buildBusinessDedicatedVideoPayload(parameters: Record<string, unknown>, refs: readonly ResolvedBusinessDedicatedVideoReference[]): Record<string, unknown> {
  const caps = getBusinessDedicatedVideoCapability(typeof parameters.model === "string" ? parameters.model : undefined);
  if (!caps) bad();
  if (caps.family === "happywan" || caps.family === "magi2" || caps.family === "kling4.5" || caps.family === "omni") return buildFrameVideo(parameters, refs, caps);
  const wan = caps.family === "wan2.7";
  const wan22 = caps.family === "wan2.2";
  const editing = caps.capability === "video-edit";
  const allowed = [
    ...DATA_KEYS,
    ...COMMON_KEYS.filter(key => !wan22 || key !== "watermark"),
    ...(wan ? ["negative_prompt", "generate_audio"] : []),
    ...(wan || wan22 ? ["prompt_extend"] : []),
    ...(editing ? ["audio_setting"] : []),
  ];
  if (Object.keys(parameters).some(key => !allowed.includes(key))) bad();
  const mode = (parameters.mode ?? "freestyle") as BusinessDedicatedVideoMode;
  assertBusinessDedicatedVideoReferences(caps, mode, refs);
  if (refs.some(ref => !validResolvedUrl(ref.url, ref.type) || (ref.voiceUrl !== undefined && !validResolvedUrl(ref.voiceUrl, "audio")))) bad();
  const prompt = parameters.prompt;
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > caps.promptMaxChars || (caps.cjkPromptMaxChars && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(prompt) && prompt.length > caps.cjkPromptMaxChars)) bad();
  const resolution = parameters.resolution ?? caps.defaultResolution ?? "720p";
  if (typeof resolution !== "string" || !caps.resolutions.includes(resolution)) bad();
  if (parameters.aspect_ratio !== undefined && (typeof parameters.aspect_ratio !== "string" || !caps.aspectRatios.includes(parameters.aspect_ratio))) bad();
  if (parameters.seed !== undefined && (typeof parameters.seed !== "number" || !Number.isSafeInteger(parameters.seed) || parameters.seed < (wan ? -1 : 0) || parameters.seed > 2147483647)) bad();
  for (const key of ["watermark", "generate_audio", "prompt_extend"]) if (parameters[key] !== undefined && typeof parameters[key] !== "boolean") bad();
  if (parameters.negative_prompt !== undefined && (typeof parameters.negative_prompt !== "string" || parameters.negative_prompt.length > 4000)) bad();
  if (parameters.audio_setting !== undefined && !["auto", "origin"].includes(String(parameters.audio_setting))) bad();
  // Editing follows the source, so an unspecified duration is deliberate. HappyHorse
  // rejects the field altogether; Wan explicitly accepts 0 as "keep source length".
  const seconds = parameters.seconds ?? caps.defaultSeconds;
  if (editing && !wan) {
    if (parameters.seconds !== undefined) bad();
  } else if (typeof seconds !== "number" || !Number.isSafeInteger(seconds) ||
    (!(wan && editing && seconds === 0) && (seconds < caps.minSeconds || seconds > caps.maxSeconds)) ||
    (caps.secondsOptions && !caps.secondsOptions.includes(seconds))) bad();
  const payload: Record<string, unknown> = { model: parameters.model, prompt, resolution: wan22 ? resolution : resolution.toUpperCase(), async: true };
  if (!wan22) payload.watermark = parameters.watermark ?? false;
  if (!(editing && !wan)) payload.seconds = seconds;
  if (!caps.aspectRatioFromSource) payload.aspect_ratio = parameters.aspect_ratio ?? "16:9";
  if (parameters.seed !== undefined) payload.seed = parameters.seed;
  if (wan || wan22) payload.prompt_extend = parameters.prompt_extend ?? false;
  if (wan) for (const key of ["negative_prompt", "generate_audio"]) if (parameters[key] !== undefined) payload[key] = parameters[key];
  if (editing) payload.audio_setting = parameters.audio_setting ?? "auto";
  if (wan22) {
    payload.image = refs[0].url;
    if (refs[1]) payload.last_image = refs[1].url;
    return payload;
  }
  if (caps.capability === "text-to-video") {
    if (refs[0]) payload.audio_url = refs[0].url;
  } else if (caps.capability === "subject-reference") {
    payload.input_references = refs.map(ref => ({ role: "reference_image", url: ref.url, ...(ref.voiceUrl ? { voice_url: ref.voiceUrl } : {}) }));
  } else if (editing) {
    payload.input_references = refs.map(ref => ({ role: ref.type === "video" ? "video" : "reference_image", url: ref.url }));
  } else {
    const images = refs.filter(ref => ref.type === "image");
    if (images.length) payload.frame_images = images.map((ref, index) => ({ frame_type: index ? "last_frame" : "first_frame", image_url: ref.url }));
    const nonImages = refs.filter(ref => ref.type !== "image");
    if (nonImages.length) payload.input_references = nonImages.map(ref => ({ role: ref.type === "audio" ? "driving_audio" : "first_clip", url: ref.url }));
  }
  return payload;
}

function buildFrameVideo(p: Record<string, unknown>, refs: readonly ResolvedBusinessDedicatedVideoReference[], caps: BusinessDedicatedVideoCapability): Record<string, unknown> {
  const omni = caps.family === "omni";
  const magi = caps.family === "magi2", kling = caps.family === "kling4.5";
  const allowed = ["model", "mode", "prompt", "seconds", "resolution", "aspect_ratio", "generate_audio"];
  if (magi) allowed.push("seed", "prompt_extend");
  else if (!kling && !omni) allowed.push("watermark");
  if ((kling || omni) && p.generate_audio === false) bad();
  if (magi && p.seed !== undefined && (typeof p.seed !== "number" || !Number.isSafeInteger(p.seed) || p.seed < -1 || p.seed > 4294967295)) bad();
  if (Object.keys(p).some(key => !allowed.includes(key)) ||
      typeof p.prompt !== "string" || !p.prompt.trim() || p.prompt.length > caps.promptMaxChars) bad();
  const mode = (p.mode ?? "text-to-video") as BusinessDedicatedVideoMode;
  const edit = mode === "video-edit", extend = mode === "video-extend";
  const frames = mode === "image-to-video" || mode === "first-last-frame";
  const seconds = p.seconds ?? (edit ? -1 : caps.defaultSeconds);
  const ratio = p.aspect_ratio ?? (omni ? "16:9" : "adaptive");
  const resolution = p.resolution ?? caps.defaultResolution!;
  if (!caps.modes.includes(mode) || typeof seconds !== "number" || !Number.isSafeInteger(seconds) ||
      (seconds === -1 ? !caps.autoDuration : seconds < caps.minSeconds || seconds > caps.maxSeconds) || (edit && seconds !== -1) ||
      typeof ratio !== "string" || !caps.aspectRatios.includes(ratio) || ((edit || extend) && ratio !== "adaptive") ||
      typeof resolution !== "string" || !caps.resolutions.includes(resolution)) bad();
  for (const key of ["generate_audio", "watermark", "prompt_extend"]) if (p[key] !== undefined && typeof p[key] !== "boolean") bad();
  const counts = { image: 0, video: 0, audio: 0 };
  for (const ref of refs) {
    if (!ref || !Object.hasOwn(counts, ref.type) || ref.voiceUrl !== undefined || typeof ref.url !== "string" || !ref.url.startsWith("https://") || !validResolvedUrl(ref.url, ref.type)) bad();
    counts[ref.type]++;
  }
  if (counts.image > caps.maxReferenceImages || counts.video > caps.maxReferenceVideos || counts.audio > caps.maxReferenceAudio ||
      (mode === "text-to-video" && refs.length) || (mode !== "text-to-video" && !refs.length) ||
      (frames && (counts.image !== (mode === "first-last-frame" ? 2 : 1) || counts.video || counts.audio)) ||
      (edit && counts.video !== 1) || (extend && (!counts.video || counts.audio || counts.image))) bad();
  const payload: Record<string, unknown> = { model: p.model, prompt: p.prompt, seconds, resolution, aspect_ratio: ratio,
    generate_audio: p.generate_audio ?? true, async: true };
  if (omni) delete payload.generate_audio;
  if (kling && frames) delete payload.aspect_ratio;
  if (magi) {
    if (mode === "subject-reference") payload.prompt = p.prompt.replace(/\bImage\s+(\d+)\b/gi, "@Image$1");
    if (p.seed !== undefined) payload.seed = p.seed;
    if (p.prompt_extend !== undefined) payload.prompt_extend = p.prompt_extend;
  } else if (!kling && !omni) payload.watermark = p.watermark ?? false;
  if (frames) payload.frame_images = refs.map((ref, i) => ({ frame_type: i ? "last_frame" : "first_frame", image_url: ref.url }));
  else if (refs.length) {
    if (!magi && !omni) payload.reference_task_type = edit ? "edit" : extend ? "extend" : "reference";
    payload.input_references = refs.map(({type, url}) => ({ type, url }));
  }
  return payload;
}
