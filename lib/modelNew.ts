/**
 * Only reviewed releases get a badge. A newer version in the same picker
 * automatically retires the old badge, even before we review that release.
 * Keep provider IDs intact for selection and billing.
 */
type Entry = { id: string };
const releases = new Set([
  "gpt-image-2.6-flare", "gpt-image-2.6-sunburst",
  "seedance-2.6-flash", "seedance-2.6", "kling-4.5-preview", "magi-2",
  "minimax-m3", "minimax-h3", "minimax-h3-max",
]);

function base(id: string) {
  return id.toLowerCase().replace(/^(?:(?:nsfw|siraya)-)+/, "");
}

function version(id: string) {
  return /^(gpt-image-|seedance-|kling-|magi-|minimax-[mh])(\d+)(?:\.(\d+))?(?:-|$)/.exec(base(id));
}

export function isNewModel(modelId: string | null | undefined, catalog: readonly Entry[] = []): boolean {
  if (!modelId || !releases.has(base(modelId))) return false;
  const current = version(modelId);
  if (!current) return false;
  return !catalog.some(({id}) => {
    const other = version(id);
    return other && other[1] === current[1] && (
      +other[2] > +current[2] ||
      (+other[2] === +current[2] && Number(other[3] ?? 0) > Number(current[3] ?? 0))
    );
  });
}

export function showcaseBadge(badge: string | null, modelId: string | null, catalog: readonly Entry[]) {
  if (!modelId) return badge;
  if (badge && !/^(新|new|最新|新品|新着)$/i.test(badge.trim())) return badge;
  return isNewModel(modelId, catalog) ? "新" : null;
}

// Provider "created" timestamps are often identical for the entire catalogue.
// Rank reviewed releases first. A successor inherits its family's position,
// but not its NEW badge. Compare numbers only inside a family (2.10 > 2.9).
const featured = [
  "gpt-image-2.6", "seedance-2.6", "kling-4.5", "magi-2",
  "seedream-5.5", "gemini-nano-banana-3", "minimax-m3", "minimax-h3",
];

function orderKey(id: string) {
  const clean = base(id).replace(/^(?:dola|bytedance)-/, "");
  const match = /^([a-z][a-z-]*?)(\d+(?:\.\d+)*)(?:-|$)/.exec(clean);
  const family = match?.[1] ?? clean;
  const parts = match?.[2].split(".").map(Number) ?? [];
  return { family, parts, adult: /(?:^|-)(?:nsfw|spicy|uncensored)(?:-|$)/i.test(id) };
}
function compareVersions(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}
const priority = featured.map(orderKey);
export function newestFirst<T extends Entry>(entries: readonly T[]): T[] {
  const families = new Map<string, number>();
  const ranked = entries.map((entry, i) => {
    const key = orderKey(entry.id);
    const rank = priority.findIndex(p => p.family === key.family && compareVersions(key.parts,p.parts) <= 0);
    if (!families.has(key.family)) families.set(key.family,i);
    return { entry, ...key, flash26: base(entry.id) === "seedance-2.6-flash", rank: rank < 0 ? priority.length : rank, group: families.get(key.family)! };
  });
  return ranked.sort((a,b) =>
    Number(a.adult) - Number(b.adult) || a.rank - b.rank || a.group - b.group ||
    compareVersions(a.parts,b.parts) || Number(b.flash26) - Number(a.flash26)
  ).map(row => row.entry);
}
