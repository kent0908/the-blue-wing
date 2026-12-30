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
    // Pinned upload IDs are account preferences. Recheck account and owner before returning names.
    const pinned=[...new Set((req.nextUrl.searchParams.get("pinned")??"").split(",")
      .filter(id=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)))].slice(0,120);
    if(!pinned.length)return businessJson({cast:result.rows});
    const own=await sql.query<{uploadId:string;name:string}>(`
      select id as "uploadId",left(filename,80) as name from business_asset_uploads
      where account_id=$1 and user_id=$2 and id=any($3::uuid[])
        and media_type='image' and blob_etag is not null`,[auth.account.id,auth.user.id,pinned]);
    const byId=new Map([...own.rows,...result.rows].map(p=>[p.uploadId,p]));
    const cast=[...new Set([...pinned,...result.rows.map(p=>p.uploadId)])].flatMap(id=>byId.get(id)??[]);
    return businessJson({cast});
  } catch(error){return businessErrorResponse(req,error);}
}
