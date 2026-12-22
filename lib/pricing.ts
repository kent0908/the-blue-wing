import { reserveRetailCredits, tariffFor, type RetailSpec,type Tariff } from "./retailMeter";
import { canonicalBillingModel } from "./billingModel";
import { creditCostFromRate } from "./creditFormula";
import { videoProviderPrice, VIDEO_PROVIDER_TARIFFS } from "./videoProviderPrices";
import { getKlingVideoModel } from "./klingVideo";
import { getMiniMaxVideoModel } from "./minimaxVideo";
/**
 * Cost estimation.
 *
 * SIRAYA bills text by tokens, images per image (n × image_price) and video
 * per second (seconds × video_second_price) — see
 * https://docs.siraya.ai/docs/observability/billing-transparency/
 *
 * Exact per-model rates live on console.siraya.ai/models and are not exposed
 * in the public docs, so these are ESTIMATES used for the pre-flight quote in
 * the UI. Actual charges come back in the `usage` object of every response and
 * are what the UI shows after a run. Adjust the table below once you have your
 * account's real rate card.
 */

export type Modality = "text" | "image" | "video";

export interface RateCard {
  /** USD per 1M input tokens */
  inputPerMTok?: number;
  /** USD per 1M output tokens */
  outputPerMTok?: number;
  /** USD per generated image */
  perImage?: number;
  /** USD per second of generated video */
  perSecond?: number;
}

/** Matched by longest-prefix against the model id. */
const RATES: Array<[string, RateCard]> = [
  // ---- video ----
  ["veo3.1", { perSecond: 0.4 }],
  ["veo", { perSecond: 0.35 }],
  ["sora-2", { perSecond: 0.3 }],
  ["sora", { perSecond: 0.3 }],
  ["seedance-2.5", { perSecond: 0.15 }],
  ["seedance-2.0", { perSecond: 0.12 }],
  ["seedance", { perSecond: 0.1 }],
  // ---- image ----
  ["gpt-image-2.5-sunburst", { perImage: 0.04 }],
  ["gpt-image-2.5-flare", { perImage: 0.04 }],
  ["gpt-image-2", { perImage: 0.04 }],
  ["imagen-4", { perImage: 0.04 }],
  ["nano-banana", { perImage: 0.03 }],
  ["seedream", { perImage: 0.03 }],
  ["bytedance-seedream-4.5", { perImage: 0.04 }],
  ["dola-seedream-5.0-lite", { perImage: 0.035 }],
  ["dola-seedream-5.0-pro", { perImage: 0.045 }],
  ["gemini-2.5-flash-image", { perImage: 0.03 }],
  ["gemini-3.1-flash-lite-image", { perImage: 0.02 }],
  ["gemini-3.1-flash-image", { perImage: 0.04 }],
  ["gemini-3-pro-image", { perImage: 0.06 }],
  // ---- text ----
  // curated 文字創作 picks — SIRAYA list prices read from
  // llm-ext-api.siraya.ai/api/v1/models on 2026-09-16 (off-peak for DeepSeek)
  ["deepseek-v4.1-flash", { inputPerMTok: 0.15, outputPerMTok: 0.6 }],
  ["gemini-3.5-flash", { inputPerMTok: 1.5, outputPerMTok: 9 }],
  ["gemini-3.8-flash", { inputPerMTok: 0.75, outputPerMTok: 3.75 }],
  // SIRAYA public catalogue, 2026-10-09; token costs, not retail credits.
  ["gemini-3.1-pro-preview", { inputPerMTok: 2, outputPerMTok: 12 }],
  ["gemini-3.5-flash-lite", { inputPerMTok: 0.3, outputPerMTok: 2.5 }],
  ["gpt-5.4-mini", { inputPerMTok: 0.75, outputPerMTok: 4.5 }],
  ["claude-haiku-4.5", { inputPerMTok: 1, outputPerMTok: 5 }],
  // MiniMax Standard short-context reference, not a verified SIRAYA invoice.
  ["minimax-m3", { inputPerMTok: .3, outputPerMTok: 1.2 }],
  ["claude-opus", { inputPerMTok: 15, outputPerMTok: 75 }],
  ["claude-sonnet", { inputPerMTok: 3, outputPerMTok: 15 }],
  ["claude-haiku", { inputPerMTok: 0.8, outputPerMTok: 4 }],
  ["gpt-5", { inputPerMTok: 1.25, outputPerMTok: 10 }],
  ["gpt-4o", { inputPerMTok: 2.5, outputPerMTok: 10 }],
  ["gemini-3", { inputPerMTok: 1.25, outputPerMTok: 10 }],
  ["gemini", { inputPerMTok: 0.5, outputPerMTok: 3 }],
  ["deepseek", { inputPerMTok: 0.28, outputPerMTok: 0.42 }],
  ["qwen", { inputPerMTok: 0.3, outputPerMTok: 0.9 }],
  ["kimi", { inputPerMTok: 0.6, outputPerMTok: 2.5 }],
  ["glm", { inputPerMTok: 0.4, outputPerMTok: 1.6 }],
  ["grok", { inputPerMTok: 3, outputPerMTok: 15 }],
  ["minimax", { inputPerMTok: 0.4, outputPerMTok: 2.2 }],
  ["llama", { inputPerMTok: 0.2, outputPerMTok: 0.6 }],
];

const FALLBACK: RateCard = { inputPerMTok: 1, outputPerMTok: 4, perImage: 0.04, perSecond: 0.2 };

export function rateFor(modelId: string): RateCard {
  const id = modelId.toLowerCase();
  if (VIDEO_PROVIDER_TARIFFS[id]) return { perSecond: Math.max(...VIDEO_PROVIDER_TARIFFS[id].filter(t => t.resolution === VIDEO_PROVIDER_TARIFFS[id][0].resolution).map(t => t.max)) };
  let best: RateCard | null = null;
  let bestLen = -1;
  for (const [prefix, card] of RATES) {
    if (id.includes(prefix) && prefix.length > bestLen) {
      best = card;
      bestLen = prefix.length;
    }
  }
  return best ?? FALLBACK;
}

/** Rough token estimate — good enough for a pre-flight quote. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const cjk = (text.match(/[㐀-鿿豈-﫿]/g) || []).length;
  const rest = text.length - cjk;
  return Math.ceil(cjk / 1.5 + rest / 4);
}

export interface EstimateInput {
  model: string;
  modality: Modality;
  prompt: string;
  maxTokens?: number;
  imageCount?: number;
  seconds?: number;
  resolution?: string;
}

export function estimateCost(input: EstimateInput): number {
  // The original vendor's reference is not a confirmed SIRAYA output tariff.
  if (input.modality === "text" && canonicalBillingModel(input.model).toLowerCase() === "minimax-m3") return Number.NaN;
  const rate = rateFor(input.model);
  switch (input.modality) {
    case "image":
      return (rate.perImage ?? FALLBACK.perImage!) * (input.imageCount ?? 1);
    case "video":
      if (VIDEO_PROVIDER_TARIFFS[input.model.toLowerCase()]) {
        const tariff = videoProviderPrice(input.model, input.resolution);
        // A missing/unsupported tier is not a zero-price generation.
        if (!tariff) return Number.NaN;
        return tariff.max * (input.seconds ?? 5);
      }
      if (/^wan3\.0-video(?:-prime)?$/i.test(input.model)) {
        const prime = /-prime$/i.test(input.model);
        const rates: Record<string, number> = prime ? {"480p":.068,"720p":.14,"1080p":.28} : {"480p":.05,"720p":.1,"1080p":.2};
        return (rates[input.resolution ?? "720p"] ?? rates["720p"]) * (input.seconds ?? 5);
      }
      return (rate.perSecond ?? FALLBACK.perSecond!) * (input.seconds ?? 5);
    case "text":
    default: {
      const inTok = estimateTokens(input.prompt);
      const outTok = input.maxTokens ?? 1024;
      return (
        (inTok / 1_000_000) * (rate.inputPerMTok ?? FALLBACK.inputPerMTok!) +
        (outTok / 1_000_000) * (rate.outputPerMTok ?? FALLBACK.outputPerMTok!)
      );
    }
  }
}

export function formatUSD(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n === 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

/* ---- editable credit rate card (mirrors lib/rateCard.ts on the client) ---- */

export type RateCardEntry = {modelId:string; modality:Modality} & ({metered:true;retailTariff?:Tariff} | {metered?:false; credits:number});

/**
 * Credits a generation will cost per the /api/rates card. Returns null when the
 * model has no entry, so the UI can show that the site rate is unavailable.
 */
export function creditsFromRateCard(
  rates: RateCardEntry[],
  modelId: string,
  opts: RetailSpec
): number | null {
  const canonical = canonicalBillingModel(modelId).toLowerCase();
  const hit = rates.find((r) => r.modelId.toLowerCase() === canonical);
  if (!hit) return null;
  if (hit.metered) {const tariff=hit.retailTariff??tariffFor(modelId);return tariff ? reserveRetailCredits(tariff,opts) : null;}
  return creditCostFromRate({ modality: hit.modality, credits: hit.credits, ...opts });
}

/** Classify a model id into a modality using its id and SIRAYA's model families. */
export function modalityOf(modelId: string): Modality {
  if (getKlingVideoModel(modelId)) return "video";
  if (getMiniMaxVideoModel(modelId)) return "video";
  const id = modelId.toLowerCase();
  if (/^kling-image-/.test(id)) return "image";
  if (/^gemini-omni-|^magi-2$|veo|sora|seedance|video|wan|kling|hailuo|happyhorse/.test(id)) return "video";
  if (/image|imagen|seedream|nano-banana|flux|dall/.test(id)) return "image";
  return "text";
}
