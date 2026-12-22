/** A preview needs settings only. Never send the prompt, references or generation key. */
export interface BusinessPriceSettings {
  model: string;
  kind: "image" | "video" | "text";
  seconds?: number;
  /** Sum of decoded clip lengths. Never infer this from the number of images. */
  inputSeconds?: number;
  resolution?: string;
  aspect?: string;
  size?: string;
  count?: number;
  audio?: boolean;
  videoInput: boolean;
  referenceCount: number;
  rewrite: boolean;
}

export type BusinessPriceUnit = "second" | "inputSecond" | "videoTotal" | "image" | "referenceImage" | "request" | "input" | "output" | "imageInput" | "imageOutput" | "audioInput" | "videoInput" | "reasoning" | "cache" | "cacheAudio" | "cacheImage" | "cacheVideo" | "cacheWrite" | "cacheWrite5m" | "cacheWrite60m";
interface PriceLine { unit: BusinessPriceUnit; price: string; scale: number }
export interface PriceRule {
  labelAdjusted?: boolean;
  conditions: unknown[];
  lines: PriceLine[];
  complete: boolean;
}
export interface BusinessPricePreview {
  labelAdjusted?: boolean;
  currency: "USD";
  total?: { low: string; high: string; basis: "seconds" | "images" | "videoTokens" | "request" };
  video?: { seconds: number; inputSeconds?: number; tokens?: number; estimate: string; assumedAspect?: string };
  rates: { unit: BusinessPriceUnit; low: string; high: string }[];
  reason?: "duration" | "usage" | "settings" | "unavailable" | "inputDuration";
}

const units: Record<string, BusinessPriceUnit> = {
  output_video_seconds: "second", input_video_seconds: "inputSecond",
  video_seconds: "second", video_total_duration: "videoTotal", image_generation: "image", input_image_count: "referenceImage", request_count: "request", requests: "request", request: "request",
  input_tokens: "input", output_tokens: "output", video_tokens: "output", output_video_tokens: "output",
  input_image_tokens: "imageInput", image_input_tokens: "imageInput", output_image_tokens: "imageOutput", image_output_tokens: "imageOutput",
  input_audio_tokens: "audioInput", input_video_tokens: "videoInput",
  reasoning_tokens: "reasoning", cache_read_tokens: "cache", cache_image_tokens: "cacheImage", cache_audio_tokens: "cacheAudio", cache_video_tokens: "cacheVideo",
  cache_write_tokens: "cacheWrite", "cache_write_tokens_(5_minutes)": "cacheWrite5m", "cache_write_tokens_(60_minutes)": "cacheWrite60m",
};
const tokenUnit = (unit: BusinessPriceUnit) => !["second", "inputSecond", "videoTotal", "image", "referenceImage", "request"].includes(unit);
const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const keyOf = (value: string) => value.trim().toLowerCase().replace(/[ -]+/g, "_");

// Preserve the exact published decimal. Round only the final display estimate.
const PRECISION = BigInt(10_000_000_000);
const decimal = (n: bigint) => (n / PRECISION) + "." + (n % PRECISION).toString().padStart(10, "0");
function toDecimal(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,10})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * PRECISION + BigInt(fraction.padEnd(10, "0"));
}

export function priceRules(value: unknown, source: "public" | "console"): PriceRule[] {
  const model = object(value);
  if (!model) return [];
  const catalogueRules = source === "public" ? model.pricing : model.rules;
  // Console repeats the default rule on the model; rules remain authoritative when present.
  const rawRules = Array.isArray(catalogueRules) && catalogueRules.length ? catalogueRules
    : source === "console" ? [{ conditions: [], sale_prices_by_billing_unit: model.sale_prices_by_billing_unit }] : [];
  return rawRules.flatMap(raw => {
    const rule = object(raw);
    const fields = source === "public" ? rule?.units : rule?.sale_prices_by_billing_unit;
    if (!rule || (source === "public" ? rule.currency : model.currency) !== "USD" || !Array.isArray(rule.conditions) || !Array.isArray(fields)) return [];
    const lines = fields.flatMap((field): PriceLine[] => {
      const row = object(field);
      const meter = object(row?.billing_unit);
      const name = source === "public" ? row?.billingUnit : meter?.code;
      const price = source === "public" ? row?.salePrice : row?.sale_price;
      const scale = Number(source === "public" ? row?.unitScale : row?.unit_scale);
      const unit = typeof name === "string" ? units[keyOf(name)] : undefined;
      if (!unit || typeof price !== "string" || toDecimal(price) === null || !Number.isSafeInteger(scale) || scale < 1 || scale > 1e9) return [];
      return [{ unit, price, scale }];
    });
    const complete = lines.length > 0 && fields.length === lines.length;
    const conditions = rule.conditions;
    // Two public Kling rows contradict their own tier labels. Match only those
    // exact shapes, preserve the provider's price, and disclose the assumption.
    if (source === "public" && conditions.length === 2 && lines.length === 1 && lines[0].unit === "second") {
      const [resolution, flag] = conditions.map(object);
      if (resolution?.attribute === "Video Resolution" && resolution.operator === "eq" && resolution.value === "1080" &&
          flag?.operator === "eq" && flag.value === "false") {
        if (model.code === "kling-3.0" && rule.name === "resolution=720 (no native audio)" && flag.attribute === "Include Output Audio")
          return [{ conditions: [{ ...resolution, value: "720" }, flag], lines, complete, labelAdjusted: true }];
        if (model.code === "kling-2.6" && rule.name === "resolution=1080 (no native audio)" && flag.attribute === "Include Motion Control")
          return [{ conditions: [...conditions, { ...flag, attribute: "Include Output Audio" }], lines, complete, labelAdjusted: true }];
      }
    }
    return [{ conditions, lines, complete }];
  });
}

function imagePixels(value?: string) {
  const match = value?.match(/^(\d{1,4})[x×](\d{1,4})$/i);
  return match ? Number(match[1]) * Number(match[2]) : undefined;
}

function resolutionNumber(value?: string) {
  return value?.toLowerCase() === "4k" ? 2160 : value?.toLowerCase() === "2k" ? 1440
    : /^\d{3,4}p$/i.test(value ?? "") ? Number(value!.slice(0, -1)) : undefined;
}

function condition(value: unknown, settings: BusinessPriceSettings): boolean | undefined {
  const rule = object(value);
  if (!rule || typeof rule.attribute !== "string" || typeof rule.value !== "string") return;
  let actual: boolean | number | undefined;
  switch (keyOf(rule.attribute)) {
    case "video_resolution": actual = resolutionNumber(settings.resolution); break;
    case "long_image_page_type": if (settings.model === "kling-image-4.0-long") actual = 2; break;
    case "image_resolution": actual = /^[124]K$/i.test(settings.size ?? "") ? parseInt(settings.size!) : imagePixels(settings.size); break;
    case "include_video_url": actual = settings.videoInput; break;
    case "include_output_audio": actual = settings.audio; break;
    case "include_motion_control":
    case "include_voice_control":
      // These controls are not submitted by the business creation form.
      actual = false; break;
  }
  if (typeof actual === "boolean") {
    if (!["true", "false"].includes(rule.value.toLowerCase())) return;
    const equal = actual === (rule.value.toLowerCase() === "true");
    return rule.operator === "eq" ? equal : rule.operator === "neq" ? !equal : undefined;
  }
  if (typeof actual === "number" && /^\d+(?:\.\d+)?$/.test(rule.value)) {
    const expected = Number(rule.value);
    switch (rule.operator) {
      case "eq": return actual === expected;
      case "neq": return actual !== expected;
      case "gt": return actual > expected;
      case "gte": return actual >= expected;
      case "lt": return actual < expected;
      case "lte": return actual <= expected;
    }
  }
}

// Estimate at 24 fps. 4K uses double the 1080p dimensions on both axes.
const seedanceDimensions: Record<string, Record<string, [number, number]>> = {
  "480p": { "16:9": [854, 480], "4:3": [752, 560], "1:1": [640, 640], "3:4": [560, 752], "9:16": [480, 854], "21:9": [992, 432] },
  "720p": { "16:9": [1280, 720], "4:3": [1112, 834], "1:1": [960, 960], "3:4": [834, 1112], "9:16": [720, 1280], "21:9": [1470, 630] },
  "1080p": { "16:9": [1920, 1080], "4:3": [1664, 1248], "1:1": [1440, 1440], "3:4": [1248, 1664], "9:16": [1080, 1920], "21:9": [2206, 946] },
};

const positiveInt = (n?: number): n is number => Number.isSafeInteger(n) && n! > 0;

function costsForRule(rule: PriceRule, settings: BusinessPriceSettings) {
  if (!rule.complete || settings.rewrite) return;
  const { lines } = rule;
  const line = lines[0];
  if (!line) return;
  const charge = (price: PriceLine, count: number) => toDecimal(price.price)! * BigInt(count) / BigInt(price.scale);
  const cost = (basis: NonNullable<BusinessPricePreview["total"]>["basis"], amount: bigint) => ({ basis, amounts: [amount] });
  const input = settings.videoInput ? settings.inputSeconds : 0;
  const knownInput = input !== undefined && Number.isFinite(input) && (settings.videoInput ? input > 0 : input === 0);
  // Keep sub-second references in milliseconds to avoid rounding each clip up.
  const timeCharge = (row: PriceLine, seconds: number) => charge(row, Math.round(seconds * 1000)) / BigInt(1000);
  if (settings.kind === "video" && positiveInt(settings.seconds)) {
    if (lines.length === 1 && line.unit === "videoTotal" && knownInput)
      return { ...cost("seconds", timeCharge(line, settings.seconds + input)), inputSeconds: input };
    const output = lines.find(row => row.unit === "second");
    const source = lines.find(row => row.unit === "inputSecond");
    if (output && lines.length === (source ? 2 : 1) && (!source || knownInput)) {
      const inputSeconds = source ? input! : 0;
      return { ...cost("seconds", charge(output, settings.seconds) + (source ? timeCharge(source, inputSeconds) : BigInt(0))), inputSeconds };
    }
  }
  if (lines.length === 2 && settings.kind === "image" && /^kling-image-4\.0(?:-long)?$/.test(settings.model)
      && settings.count === 1 && Number.isSafeInteger(settings.referenceCount) && settings.referenceCount >= 0) {
    const result = lines.find(l => l.unit === "image"), source = lines.find(l => l.unit === "referenceImage");
    if (result && source) return cost("images", charge(result, 1) + charge(source, settings.referenceCount));
  }
  if (lines.length === 1 && line.unit === "image" && settings.kind === "image" && positiveInt(settings.count) &&
      // Seedream Pro can add reference-image fees outside the displayed base rate.
      !(settings.model.toLowerCase() === "dola-seedream-5.0-pro" && settings.referenceCount > 1))
    return cost("images", charge(line, settings.count));
  if (lines.length === 1 && line.unit === "request") return cost("request", charge(line, 1));

  const uhd = resolutionNumber(settings.resolution) === 2160;
  const table = seedanceDimensions[uhd ? "1080p" : settings.resolution?.toLowerCase() ?? ""];
  const fixed = table?.[settings.aspect ?? ""];
  const adaptive = !settings.aspect || settings.aspect === "adaptive";
  const dimensions = fixed ? [fixed] : table && adaptive ? Object.values(table) : [];
  if (settings.kind === "video" && /^(?:(?:siraya|nsfw|bytedance)-)*seedance-(?:1\.[05]-pro(?:-fast)?|2\.[056](?:-fast|-mini|-flash)?)$/i.test(settings.model) &&
      knownInput && dimensions.length && positiveInt(settings.seconds)) {
    const outputs = lines.filter(row => row.unit === "output");
    const output = outputs[0];
    if (outputs.length !== 1 || !lines.every(row => row === output || (row.unit === "reasoning" &&
        row.scale === output.scale && toDecimal(row.price) === toDecimal(output.price)))) return;
    // Observed Seedance 2.6 UHD receipts include the endpoint frame for
    // text/image prompts (8 s = 1,563,300 tokens at 3840×2160). Limit this
    // calibration to that path until other modes have matching receipts.
    const endpoint = uhd && !settings.videoInput && /^siraya-seedance-2\.6$/i.test(settings.model) ? 1 : 0;
    const frames = 24 * (settings.seconds + input) + endpoint;
    const tokens = dimensions.map(([w, h]) => Math.ceil(w * h * (uhd ? 4 : 1) * frames / 1024));
    return { basis: "videoTokens" as const, amounts: tokens.map(n => charge(output, n)), inputSeconds: input,
      tokens: tokens[0], assumedAspect: adaptive ? "16:9" : undefined };
  }
}

export function estimateBusinessPrice(settings: BusinessPriceSettings, rules: PriceRule[]): BusinessPricePreview {
  const statuses = rules.map(rule => ({ rule, matches: rule.conditions.map(c => condition(c, settings)) }));
  // Unknown predicates (time, tokens, etc.) must not be treated as confirmed matches.
  const possible = statuses.filter(({ matches }) => !matches.includes(false));
  const confirmedConditional = possible.some(({ matches }) => matches.length && matches.every(m => m === true));
  const candidates = possible.filter(({ matches }) => !confirmedConditional || matches.length > 0);
  const ranges = new Map<BusinessPriceUnit, bigint[]>();
  for (const { rule } of candidates) for (const row of rule.lines) {
    const amount = toDecimal(row.price)! * BigInt(tokenUnit(row.unit) ? 1_000_000 : 1) / BigInt(row.scale);
    if (!ranges.has(row.unit)) ranges.set(row.unit, []);
    ranges.get(row.unit)!.push(amount);
  }
  const range = (values: bigint[]) => {
    const sorted = [...values].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    return { low: decimal(sorted[0]), high: decimal(sorted[sorted.length - 1]) };
  };
  const totals = candidates.map(({ rule }) => costsForRule(rule, settings));
  const first = totals[0];
  const total = first && candidates.some(({ matches }) => matches.every(m => m === true)) &&
    totals.every(cost => cost?.basis === first.basis)
    ? { basis: first.basis, ...range(totals.flatMap(cost => cost!.amounts)) } : undefined;
  const rates = Array.from(ranges, ([unit, prices]) => ({ unit, ...range(prices) }));
  // Do not pick the first row of overlapping or unverified tariff conditions.
  const video = total && first && "inputSeconds" in first && candidates.every(c => c.matches.every(m => m === true)) &&
    totals.every(cost => cost?.amounts[0] === first.amounts[0]) ? {
      estimate: decimal(first.amounts[0]), seconds: settings.seconds!, inputSeconds: first.inputSeconds || undefined,
      ...("tokens" in first ? { tokens: first.tokens, assumedAspect: first.assumedAspect } : {}),
    } : undefined;
  const reason = total ? undefined : rates.length === 0 ? "unavailable"
    : settings.kind === "video" && !positiveInt(settings.seconds) ? "duration"
    : settings.kind === "video" && settings.videoInput && !settings.inputSeconds && rates.some(r => ["videoTotal", "inputSecond", "output"].includes(r.unit)) ? "inputDuration"
    : settings.kind === "video" || settings.rewrite ? "settings" : "usage";
  const labelAdjusted = rules.some(rule => rule.labelAdjusted) && (settings.model === "kling-3.0"
    ? settings.audio === false && ["720p", "1080p"].includes(settings.resolution ?? "") : settings.resolution === "1080p");
  return { currency: "USD", total, video, rates, reason, labelAdjusted };
}
