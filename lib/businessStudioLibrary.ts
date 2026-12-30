import "server-only";
import { randomUUID } from "node:crypto";
import {sql} from "./db";
import {BusinessError} from "./businessTypes";
import {isAdultVerified, type AdultGateUser} from "./adultGate";

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const bad=()=>{throw new BusinessError("invalid_body",400);};
const missing=():never=>{throw new BusinessError("not_found",404);};
type Row=AdultGateUser & {id:string;asset_id:string;owner_id:string;recipient_id:string;user_id:string;filename:string;media_type:string;company_name:string};
const eligible="a.status='approved' and u.status='active' and u.email_verified";
const media=` from business_studio_shares s
  join business_asset_uploads f on f.id=s.asset_id and f.account_id=s.owner_id and f.blob_etag is not null
  join business_accounts a on a.id=s.owner_id and a.user_id=f.user_id join users u on u.id=a.user_id `;

export async function getGrant(account:string,id:string){
  if(!uuid.test(id))return missing();
  const {rows}=await sql.query<Row>(`select s.asset_id,s.owner_id,a.user_id,u.birth_date,u.adult_confirmed_at
    ${media} where s.recipient_id=$1 and s.id=$2 and ${eligible}`,[account,id]);
  if(!rows[0]||!isAdultVerified(rows[0]))return missing();
  return rows[0];
}
export async function studioLibrary(account:string){
  const {rows:items}=await sql.query<{item:string}>(`select item from business_studio_favorites v
    where account_id=$1 and (item not like 'cast:%' or exists (
      select 1 from business_asset_uploads f where f.account_id=$1 and 'cast:'||f.id::text=v.item and f.blob_etag is not null))
    order by created_at desc,item`,[account]);
  const {rows}=await sql.query<Row>(`select s.id,s.owner_id,s.recipient_id,f.filename,f.media_type,u.birth_date,u.adult_confirmed_at,
    case when s.owner_id=$1 then r.company_name else a.company_name end as company_name
    ${media} join business_accounts r on r.id=s.recipient_id
    where (s.owner_id=$1 or s.recipient_id=$1) and ${eligible} order by s.created_at desc`,[account]);
  return {items:items.map(v=>v.item),shares:rows.filter(row=>isAdultVerified(row)).map(row=>({
    id:row.id,sent:row.owner_id===account,name:row.filename,type:row.media_type,company:row.company_name,
    ...(row.owner_id===account?{recipient:row.recipient_id}:{})
  }))};
}
export async function changeLibrary(account:string,body:Record<string,unknown>){
  const {action,id,recipient}=body;
  if(action==="favorite"||action==="remove"||action==="import"){
    const items=action==="import"?body.items:[id];
    if(!Array.isArray(items)||items.length>48||items.some(x=>typeof x!=="string"||
        !/^(?:(?:image|video|text)[012]|transition|captions)$/.test(x)&&!(x.startsWith("cast:")&&uuid.test(x.slice(5)))))return bad();
    if(action==="remove")await sql.query("delete from business_studio_favorites where account_id=$1 and item=$2",[account,id]);
    else if(items.length)await sql.query(`insert into business_studio_favorites(account_id,item)
      select $1::uuid,entry from unnest($2::text[]) as entry
      where entry not like 'cast:%' or exists (select 1 from business_asset_uploads
        where account_id=$1 and 'cast:'||id::text=entry and media_type='image' and blob_etag is not null)
      on conflict do nothing`,[account,items]);
  }else if(action==="revoke"){
    if(typeof id!=="string"||!uuid.test(id))return bad();
    await sql.query("delete from business_studio_shares where owner_id=$1 and id=$2",[account,id]);
  }else if(action==="share"){
    if(typeof id!=="string"||!uuid.test(id)||typeof recipient!=="string"||!uuid.test(recipient)||recipient===account)return bad();
    const {rows}=await sql.query<AdultGateUser>(`select u.birth_date,u.adult_confirmed_at from business_accounts a
      join users u on a.user_id=u.id where a.id=$1 and ${eligible}`,[recipient]);
    if(!rows[0]||!isAdultVerified(rows[0]))return missing();
    const grant=await sql.query(`insert into business_studio_shares(id,asset_id,owner_id,recipient_id)
      select $1,f.id,f.account_id,$4 from business_asset_uploads f where f.id=$2 and f.account_id=$3
      and f.blob_etag is not null on conflict(asset_id,recipient_id) do update set owner_id=excluded.owner_id returning id`,
      [randomUUID(),id,account,recipient]);
    if(!grant.rows.length)return missing();
  }else return bad();
  return studioLibrary(account);
}
