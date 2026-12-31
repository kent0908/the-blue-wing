import "server-only";
import { sql } from "./db";
import { BusinessError } from "./businessTypes";
import { businessReferenceResponse } from "./businessReferenceUrls";
import { businessGeneratedImageSourceResponse } from "./businessGeneratedReferences";
import { businessUploadSourceResponse } from "./businessAssetUploads";
import { BusinessProviderAssetSubmitError, getBusinessProviderAsset, registerBusinessProviderFile } from "./businessProviderAssets";

type Source = { type: "image" | "video" | "audio"; url: string };
type Owner = { userId: number; accountId: string; credential: { id: string; apiKey: string } };
type Registration = { provider_asset_id: string | null };
const pending = () => new BusinessError("seedance_registration_pending", 409);
const rejected = () => new BusinessError("seedance_registration_failed", 400);
const uncertain = () => new BusinessError("seedance_registration_unknown", 409);

// Only consume grants minted and verified by the three internal source resolvers.
// No HTTP fetch of a user-supplied URL. Registration uploads the verified file itself.
async function sourceFile(key: string, url: string) {
  const token = new URL(url).pathname.split("/").pop()!;
  const response = key.startsWith("local:") ? await businessReferenceResponse(token)
    : key.startsWith("generated:") ? await businessGeneratedImageSourceResponse(token)
    : await businessUploadSourceResponse(token);
  if (!response.ok) throw rejected();
  const file = await response.blob();
  const ext = ({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"} as Record<string,string>)[file.type];
  if (!ext || !file.size || file.size >= 30 * 1024 * 1024) throw rejected();
  return { file, ext };
}

async function ensureImage(owner: Owner, key: string, url: string) {
  const {userId,accountId,credential} = owner;
  const args = [userId,accountId,credential.id,key];
  let name: string | undefined;
  if (key.startsWith("business:")) {
    const {rows} = await sql.query<Registration & {filename:string;status:string;credential_id:string}>(
      "select provider_asset_id,filename,status,credential_id from business_asset_uploads where user_id=$1 and account_id=$2 and id=$3 and blob_etag is not null",
      [userId,accountId,key.slice(9)]);
    const original = rows[0];
    if (!original) throw rejected();
    if (original.credential_id === credential.id) {
      if (original.provider_asset_id) return original.provider_asset_id;
      if (original.status === "unknown" || original.status === "registering") throw uncertain();
    }
    name = original.filename;
  }
  const lookup = async () => (await sql.query<Registration>(
    "select provider_asset_id from business_seedance_registrations where user_id=$1 and account_id=$2 and credential_id=$3 and source_key=$4",args)).rows[0];
  const saved = await lookup();
  if (saved?.provider_asset_id) return saved.provider_asset_id;
  if (saved) throw uncertain();
  const {file,ext} = await sourceFile(key,url);
  // One owner per source and key version. A lost POST response must not cause an automatic replay.
  const claim = await sql.query(`insert into business_seedance_registrations(user_id,account_id,credential_id,source_key)
    select $1,$2,$3,$4 where exists(select 1 from business_credentials c join business_accounts a on a.id=c.account_id
    where c.user_id=$1 and c.account_id=$2 and c.id=$3 and c.is_active and c.revoked_at is null and a.status='approved')
    on conflict do nothing returning source_key`,args);
  if (!claim.rows.length) {
    const other = await lookup();
    if (other?.provider_asset_id) return other.provider_asset_id;
    throw pending();
  }
  try {
    const asset = await registerBusinessProviderFile({file,type:"image",name:name ?? "BlueWing-"+key.replace(":","-")+"."+ext},credential);
    // Never synthesize or convert an ID. New uploads return UUIDs, old references stay opaque.
    const result = await sql.query(`update business_seedance_registrations set provider_asset_id=$5
      where user_id=$1 and account_id=$2 and credential_id=$3 and source_key=$4 returning source_key`,[...args,asset.id]);
    if (!result.rows.length) throw uncertain();
    if (key.startsWith("business:")) {
      await sql.query(`update business_asset_uploads set provider_asset_id=$5,status=$6,error_code=null,updated_at=now()
        where user_id=$1 and account_id=$2 and credential_id=$3 and id=$4 and provider_asset_id is null`,
        [userId,accountId,credential.id,key.slice(9),asset.id,asset.status]);
    }
    return asset.id;
  } catch (error) {
    if (error instanceof BusinessProviderAssetSubmitError && !error.uncertain) {
      await sql.query("delete from business_seedance_registrations where user_id=$1 and account_id=$2 and credential_id=$3 and source_key=$4 and provider_asset_id is null",args);
      throw error.code === "business_asset_upload_rejected" ? rejected() : new BusinessError(error.code,400);
    }
    throw uncertain();
  }
}

export async function registeredSeedanceSources(owner: Owner, keys: string[], sources: Source[]) {
  const result: Source[] = [];
  const seen = new Set<string>();
  const start = Date.now();
  for (const [i,source] of sources.entries()) {
    try {
      let url = source.url;
      if (!url.startsWith("asset://")) {
        if (source.type !== "image" || !/^(local|business|generated):/.test(keys[i])) throw rejected();
        const id = await ensureImage(owner,keys[i],url);
        let asset = await getBusinessProviderAsset(id,owner.credential);
        for (let poll=0; asset.status==="processing" && poll<5 && Date.now()-start<25000; poll++) {
          await new Promise(resolve=>setTimeout(resolve,1200));
          asset = await getBusinessProviderAsset(id,owner.credential);
        }
        if (keys[i].startsWith("business:")) await sql.query(`update business_asset_uploads set status=$5,updated_at=now()
          where user_id=$1 and account_id=$2 and credential_id=$3 and provider_asset_id=$4 and status<>$5`,
          [owner.userId,owner.accountId,owner.credential.id,id,asset.status]);
        if (asset.status === "processing") throw pending();
        if (asset.status !== "active" || asset.type !== "image" || asset.id !== id) throw rejected();
        url = "asset://"+id;
      }
      // Already registered references have been checked against the pinned key by resolveBusinessProviderAssets.
      if (!/^asset:\/\/[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/.test(url)) throw rejected();
      if (seen.has(url)) throw new BusinessError("duplicate_seedance_reference");
      seen.add(url);
      result.push({ type: source.type, url });
    } catch (e) {
      const error = e instanceof BusinessError && e.code!=="not_found" ? e : rejected();
      error.referenceIndex = i+1;
      throw error;
    }
  }
  return result;
}
