import { isAdultVerified } from "@/lib/adultGate";
import { NextRequest } from "next/server";
import { assertBusinessOrigin, businessErrorResponse, businessJson, requireBusiness } from "@/lib/business";
import { hasStudioApp, getBusinessWorkflow, readBusinessWorkflowJson, saveBusinessWorkflow } from "@/lib/businessWorkflows";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Context) {
  const auth = await requireBusiness(req);
  if ("error" in auth) return auth.error;
  try {
    const workflow=await getBusinessWorkflow(auth.user.id, auth.account.id, (await ctx.params).id);
    if(hasStudioApp(workflow.graph)){
      const verified=await requireBusiness(req,{adult:true});
      if("error" in verified)return verified.error;
    }
    return businessJson({workflow});
  }
  catch (error) { return businessErrorResponse(req, error); }
}
export async function PUT(req: NextRequest, ctx: Context) {
  const auth = await requireBusiness(req);
  if ("error" in auth) return auth.error;
  try {
    assertBusinessOrigin(req);
    const body=await readBusinessWorkflowJson(req),id=(await ctx.params).id;
    if(hasStudioApp(body.graph)){
      const verified=await requireBusiness(req,{adult:true});
      if("error" in verified)return verified.error;
    }
    return businessJson({ workflow: await saveBusinessWorkflow(auth.user.id, auth.account.id,id,body,isAdultVerified(auth.user)) });
  } catch (error) { return businessErrorResponse(req, error); }
}
/** Both verbs share one CAS path; existing CanvasEditor saves with PUT. */
export const PATCH = PUT;
