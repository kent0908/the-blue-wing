import { canonicalBillingModel } from "./billingModel";
import { isGenerationPickerModel } from "./generationPickerModels";
import { videoResolutionsForModel } from "./videoModels";
import type { ModelInfo } from "./types";

type Rate = { modelId: string; modality: string };

export function hasPublicRate(rates: readonly Rate[], id: string, modality: string) {
  const key = canonicalBillingModel(id).toLowerCase();
  return rates.some(r => r.modality === modality && r.modelId.toLowerCase() === key);
}

export function publicCatalog(models: ModelInfo[], rates: Rate[]) {
  return models.filter(m => isGenerationPickerModel(m.id) && !/nsfw/i.test(m.id) &&
    (m.modality !== "video" || videoResolutionsForModel(m.id).length > 0))
    .map(m => ({ ...m, displayName: m.displayName || m.id, available: hasPublicRate(rates, m.id, m.modality) }));
}

export type PublicModel = ReturnType<typeof publicCatalog>[number];

// Share the concurrent home and sidebar reads, but never cache a failed rate lookup.
let pending: Promise<PublicModel[]> | undefined;
export function fetchPublicCatalog() {
  return pending ??= Promise.all([
    fetch("/api/models").then(r => r.ok ? r.json() : null),
    fetch("/api/rates").then(r => r.ok ? r.json() : null).catch(() => null),
  ]).then(([models, rates]) => publicCatalog(models?.models ?? [], rates?.rates ?? []))
    .finally(() => { pending = undefined; });
}
