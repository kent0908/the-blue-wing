import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiauth";
import { assertBusinessOrigin, BusinessError, businessErrorResponse, businessJson, businessNoStore, readBusinessJson } from "@/lib/business";
import { canReviewOriginal, readPromptOriginal, searchPromptRecords } from "@/lib/businessPromptReview";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    assertBusinessOrigin(req);
    const auth = await requireAdmin(req);
    if ("error" in auth) return businessNoStore(auth.error);
    const body = await readBusinessJson(req, 4096);
    if (body.action === "original") {
      if (typeof body.id !== "string" || typeof body.origin !== "string" || !["incident","support"].includes(String(body.purpose))) throw new BusinessError("invalid_body");
      return businessJson(await readPromptOriginal(auth.user.id,body.origin,body.id,String(body.purpose)));
    }
    if (body.action !== "search" || typeof body.account !== "string" || body.account.length > 254 ||
      typeof body.request !== "string" || body.request.length > 1024 || typeof body.risks !== "boolean" ||
      typeof body.offset !== "number" || !Number.isSafeInteger(body.offset) || body.offset < 0) throw new BusinessError("invalid_body");
    const [page, allowed] = await Promise.all([
      searchPromptRecords(body.account.trim(),body.request.trim(),body.risks,body.offset),
      canReviewOriginal(auth.user.id),
    ]);
    return businessJson({ ...page, allowed });
  } catch (error) { return businessErrorResponse(req,error); }
}
