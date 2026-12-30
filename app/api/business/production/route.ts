import type { NextRequest } from "next/server";
import { businessErrorResponse, businessJson, requireBusiness } from "@/lib/business";
import { localeFromRequest } from "@/lib/i18n/server";
import { samples } from "@/lib/businessProduction";
import { sql } from "@/lib/db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(req:NextRequest) {
  const auth=await requireBusiness(req,{adult:true});
  if("error" in auth) return auth.error;
  try {
    if(req.nextUrl.searchParams.get("view")!=="cast") return businessJson({samples:samples(localeFromRequest(req))});
    // The cast is a private index of portraits used in saved storyboards.
    // A workflow snapshot alone cannot confer access to another account's image.
    const result=await sql.query<{uploadId:string;name:string}>(`
      select "uploadId",name from (
        select distinct on (a.id) a.id as "uploadId",left(coalesce(nullif(p->>'name',''),a.filename),120) as name,w.updated_at
        from business_canvas_workflows w
        cross join lateral jsonb_array_elements(w.graph->'nodes') n
        cross join lateral jsonb_array_elements(case when jsonb_typeof(n->'data'->'businessItems')='array'
          then n->'data'->'businessItems' else '[]'::jsonb end) p
        join business_asset_uploads a on a.account_id=w.account_id and a.user_id=w.user_id and a.id::text=p->>'uploadId'
        where w.account_id=$1 and w.user_id=$2 and n->>'type'='loadImage' and n->>'id'='cast'
        and a.media_type='image' and a.blob_etag is not null
        order by a.id,w.updated_at desc,w.id
      ) portraits order by updated_at desc limit 60`,[auth.account.id,auth.user.id]);
    return businessJson({cast:result.rows});
  } catch(error){return businessErrorResponse(req,error);}
}
