import type {NextRequest} from "next/server";
import {businessNoStore,businessErrorResponse,requireBusiness} from "@/lib/business";
import {businessUploadPreviewResponse} from "@/lib/businessAssetUploads";
import {businessPreviewRange} from "@/lib/businessAssetPreview";
import {getGrant} from "@/lib/businessStudioLibrary";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest,ctx:{params:Promise<{id:string}>}){
  const auth=await requireBusiness(req,{adult:true});
  if("error" in auth)return auth.error;
  try{
    const grant=await getGrant(auth.account.id,(await ctx.params).id);
    const response=await businessUploadPreviewResponse(grant.user_id,grant.owner_id,grant.asset_id,req.signal,businessPreviewRange(req.headers.get("range")),true);
    return businessNoStore(response);
  }catch(err){return businessErrorResponse(req,err);}
}
