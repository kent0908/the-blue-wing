import { MAX_REF_IMAGES, sizeOptionsFor } from "../imageModels";
import { videoConstraintFor, videoResolutionsForModel } from "../videoModels";
import { creditsFromRateCard, type RateCardEntry } from "../pricing";
import type { CanvasGraph, CanvasNode } from "./types";

export function canvasNodeCredits(node: CanvasNode, rates: RateCardEntry[],graph?:CanvasGraph): number | null {
  if (node.type !== "image" && node.type !== "video") return 0;
  if (node.type === "video" && !videoResolutionsForModel(String(node.data.model ?? "")).includes(String(node.data.resolution || "480p") as never)) return null;
  const constraint = videoConstraintFor(String(node.data.model ?? ""));
  const edge=graph?.edges.filter(e=>e.toNode===node.id&&e.toPort==="image").at(-1);
  const from=graph?.nodes.find(n=>n.id===edge?.fromNode);
  const references=from?.type==="loadImage" && Array.isArray(from.data.items) && from.data.items.length ? from.data.items.length : from?1:0;
  const allowed=sizeOptionsFor(String(node.data.model??""));
  const requested=String(node.data.size||"1024x1024");
  return creditsFromRateCard(rates, String(node.data.model ?? ""), {
    imageCount: 1, references:Math.min(references,MAX_REF_IMAGES),size:allowed.includes(requested)?requested:allowed[0],audio:node.data.generate_audio!==false,
    seconds: Math.max(constraint.minSeconds, Math.min(Number(node.data.seconds) || 5, constraint.maxSeconds)),
    resolution: String(node.data.resolution || "480p"),
  });
}

export function canvasRunCredits(graph: CanvasGraph, rates: RateCardEntry[], order?: string[]): number | null {
  let total = 0;
  for (const node of graph.nodes) {
    if (order && !order.includes(node.id)) continue;
    const cost = canvasNodeCredits(node, rates, graph);
    if (cost === null) return null;
    total += cost;
  }
  return total;
}
