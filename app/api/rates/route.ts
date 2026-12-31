import { isRetiredGenerationModel } from "@/lib/generationPickerModels";
import { tariffs } from "@/lib/retailMeter";
import { NextResponse } from "next/server";
import { listRates,accountRetailRates } from "@/lib/rateCard";

export const runtime = "nodejs";
export const revalidate = 10;

/** GET /api/rates — public credit rate card, used for the pre-flight quote. */
export async function GET() {
  try {
    const [rows,account]=await Promise.all([listRates(),accountRetailRates()]);
    const disabled = new Set(rows.filter(r=>!r.active).map(r=>r.modelId.toLowerCase()));
    const metered = Object.values(tariffs).filter(t=>!disabled.has(t.id.toLowerCase())).map(t=>({modelId:t.id, modality:t.modality, metered:true}));
    const extra=account.filter(t=>!disabled.has(t.id.toLowerCase())).map(t=>({modelId:t.id,modality:t.modality,metered:true,retailTariff:t}));
    const rates = rows.filter(r=>!tariffs[r.modelId.toLowerCase()]&&!account.some(t=>t.id.toLowerCase()===r.modelId.toLowerCase()))
      .filter((r) => r.active)
      .map((r) => ({ modelId: r.modelId, modality: r.modality, credits: r.credits }));
    return NextResponse.json(
      { rates: [...rates,...metered,...extra].filter(rate => !isRetiredGenerationModel(rate.modelId)) },
      { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=60" } }
    );
  } catch {
    return NextResponse.json({ rates: [] });
  }
}
