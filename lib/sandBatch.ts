export const SAND_BATCH_URL = "https://api.sand.ai/v2/batches";
export const SAND_MODEL = "magi-2";
// The desk composes short text batches. The provider's file-upload API has separate limits.
export const MAX_BATCH_PROMPTS = 50;
export const MAX_DRAFT_BYTES = 60_000;
export const isBatchId = (id: unknown): id is string => typeof id === "string" && /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= BigInt("9223372036854775807");

export function batchFile(draft: unknown): FormData | null {
  if (typeof draft !== "string" || new TextEncoder().encode(draft).length > MAX_DRAFT_BYTES) return null;
  const prompts = draft.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!prompts.length || prompts.length > MAX_BATCH_PROMPTS || prompts.some(line => [...line].length > 15_000)) return null;
  const jsonl = prompts.map((text, i) => JSON.stringify({
    custom_id: `clip-${String(i + 1).padStart(3, "0")}`,
    body: { model: SAND_MODEL, parts: [{ type: "text", text }], duration: 5, aspectRatio: "16:9", resolution: "1080p" },
  })).join("\n") + "\n";
  const form = new FormData();
  form.set("file", new Blob([jsonl], { type: "application/x-ndjson" }), "clips.jsonl");
  form.set("completionWindow", "72h");
  return form;
}
