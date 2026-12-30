import type {NextRequest} from "next/server";
import {assertBusinessOrigin,businessJson,businessErrorResponse,readBusinessJson,requireBusiness} from "@/lib/business";
import {changeLibrary,studioLibrary} from "@/lib/businessStudioLibrary";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
  const auth=await requireBusiness(req,{adult:true});
  if("error" in auth)return auth.error;
  try{return businessJson(await studioLibrary(auth.account.id));}
  catch(err){return businessErrorResponse(req,err);}
}
export async function POST(req:NextRequest){
  const auth=await requireBusiness(req,{adult:true});
  if("error" in auth)return auth.error;
  try{
    assertBusinessOrigin(req);
    return businessJson(await changeLibrary(auth.account.id,await readBusinessJson(req)));
  }catch(err){return businessErrorResponse(req,err);}
}
