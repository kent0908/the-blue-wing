import { buildBusinessDedicatedVideoPayload, getBusinessDedicatedVideoCapability } from "./businessDedicatedVideo";
import { buildBusinessSeedancePayload, getSeedanceCapability } from "./businessSeedance";

// Paid, fixed-duration modes only. The two studios share the wire format,
// never credentials, asset ownership, billing or reference resolution.
export function studioVideo(id?: string | null) {
  if (id === "SIRAYA-Seedance-2.6" || id === "NSFW-Seedance-2.6") {
    const seedance = getSeedanceCapability(id)!;
    return { ...seedance, family: "seedance26" as const, maxReferenceImages: seedance.references.image, promptMaxChars: 12000 };
  }
  if (id === "gemini-omni-1.1-flash-preview" || id === "kling-4.5-preview" || id === "magi-2" || id === "happywan" || id === "happywan-prime")
    return getBusinessDedicatedVideoCapability(id)!;
}

type Material = { type: "image" | "video" | "audio"; url: string };
export function studioVideoPayload(body: Record<string, unknown>, mode: string, refs: Material[]) {
  const caps = studioVideo(String(body.model));
  if (!caps || !Number.isSafeInteger(body.seconds) || Number(body.seconds) < caps.minSeconds ||
      Number(body.seconds) > caps.maxSeconds || body.negative_prompt !== undefined || body.prompt_extend !== undefined ||
      (body.seed !== undefined && caps.family !== "seedance26" && caps.family !== "magi2") ||
      refs.some(r => r.type !== "image" || (caps.family !== "seedance26" && !r.url.startsWith("https://"))))
    throw new Error("invalid_studio_video");
  const p = { model: body.model, prompt: body.prompt, seconds: body.seconds, resolution: body.resolution,
    generate_audio: body.generate_audio ?? true, aspect_ratio: body.aspect_ratio ?? "16:9",
    ...(body.seed !== undefined ? { seed: body.seed } : {}),
    mode: mode === "freestyle" ? refs.length ? "subject-reference" : "text-to-video" : mode };
  if (caps.family === "seedance26") {
    const payload = buildBusinessSeedancePayload(p, refs);
    const watermark = (body.extra_body as { watermark?: boolean } | undefined)?.watermark;
    return { ...payload, extra_body: { watermark: watermark ?? false } };
  }
  return buildBusinessDedicatedVideoPayload(p, refs);
}
