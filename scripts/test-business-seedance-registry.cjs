// In-memory Postgres with fake SIRAYA and private storage. No external requests.
const {PGlite}=require("@electric-sql/pglite");
const fs=require("node:fs"),assert=require("node:assert/strict"),ts=require("typescript"),{randomUUID}=require("node:crypto");
const db=new PGlite();
class BusinessError extends Error {constructor(code){super(code);this.code=code;}}
class BusinessProviderAssetSubmitError extends BusinessError {constructor(uncertain){super("business_asset_upload_rejected");this.uncertain=uncertain;}}
const owner={userId:7,accountId:randomUUID(),credential:{id:randomUUID(),apiKey:"fixture"}};
const original=randomUUID(),existing=randomUUID(),legacy="asset-legacy-12",wf=randomUUID();
let mode="active",posts=0,reads=0,checks=0;
const read=async token=>{reads++;assert.equal(token,"fixture");return new Response("mock",{headers:{"Content-Type":"image/png"}})};
const mocks={"server-only":{}, "./db":{sql:db},"./businessTypes":{BusinessError},
 "./businessAssetUploads":{businessUploadSourceResponse:read},"./businessGeneratedReferences":{businessGeneratedImageSourceResponse:read},
 "./businessReferenceUrls":{businessReferenceResponse:read},
 "./businessProviderAssets":{BusinessProviderAssetSubmitError,
   async registerBusinessProviderFile({file},credential){
     assert.equal(file.size,4);assert.equal(credential,owner.credential);posts++;
     if(mode==="unknown"||mode==="reject")throw new BusinessProviderAssetSubmitError(mode==="unknown");
     return {id:randomUUID(),type:"image",status:mode==="processing"?"processing":"active"};
   },
   async getBusinessProviderAsset(id,credential){checks++;assert.equal(credential,owner.credential);return {id,type:"image",status:mode==="processing" && checks%2===1?"processing":mode==="failed"?"failed":"active"};}
 }};
const mod={exports:{}};
new Function("require","exports",ts.transpileModule(fs.readFileSync("lib/businessSeedanceRegistry.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>mocks[id],mod.exports);
const run=keys=>mod.exports.registeredSeedanceSources(owner,keys,keys.map(k=>({type:k==="provider:sound"?"audio":"image",url:k.startsWith("provider:")?"asset://"+k.slice(9):"https://fixture.invalid/fixture"})));
(async()=>{
 await db.exec("create table business_accounts(id uuid primary key,status text);create table business_credentials(id uuid,account_id uuid,user_id bigint,is_active boolean,revoked_at timestamptz,unique(id,account_id,user_id));create table business_asset_uploads(id uuid,user_id bigint,account_id uuid,credential_id uuid,filename text,provider_asset_id text,status text,blob_etag text,error_code text,updated_at timestamptz);");
 const migration=fs.readFileSync("scripts/business-seedance-registrations.sql","utf8");
 await db.exec(migration);await db.exec(migration);
 await db.query("insert into business_accounts values($1,'approved')",[owner.accountId]);
 await db.query("insert into business_credentials values($1,$2,7,true,null)",[owner.credential.id,owner.accountId]);
 for(const id of [original,existing])await db.query("insert into business_asset_uploads values($1,7,$2,$3,'art.png',$4,'active','etag',null,now())",[id,owner.accountId,owner.credential.id,id===existing?legacy:null]);
 const keys=["business:"+existing,"local:3","provider:sound","generated:"+wf,"business:"+original];
 const a=await run(keys);assert.equal(a[0].url,"asset://"+legacy);assert.equal(a[2].url,"asset://sound");
 for(const i of [1,3,4])assert.match(a[i].url,/^asset:\/\/[a-f0-9-]{36}$/);
 assert.deepEqual(await run(keys),a);assert.equal(posts,3);assert.equal(reads,3);
 await assert.rejects(run(["business:"+existing,"provider:"+legacy]),e=>e.referenceIndex===2&&e.code==="duplicate_seedance_reference");
 await assert.rejects(run(["business:"+randomUUID()]),e=>e.referenceIndex===1&&e.code==="seedance_registration_failed");
 mode="failed";await assert.rejects(run(["provider:sound","local:3"]),e=>e.referenceIndex===2&&e.code==="seedance_registration_failed");
 mode="reject";await assert.rejects(run(["local:5"]),/seedance_registration_failed/);
 mode="processing";checks=0;await run(["local:5"]);assert.equal(checks,2);
 mode="unknown";await assert.rejects(run(["local:6"]),/seedance_registration_unknown/);const before=posts;
 await assert.rejects(run(["local:6"]),/seedance_registration_unknown/);assert.equal(posts,before);
 mode="active";const both=await Promise.allSettled([run(["local:7"]),run(["local:7"])]);
 assert(both.some(r=>r.status==="fulfilled"));assert.equal(posts,before+1);
 await db.exec("update business_credentials set is_active=false");
 await assert.rejects(run(["local:8"]));assert.equal(posts,before+1);
 console.log("PASS Seedance registry SQL, UUID + legacy, reuse, ordering, rejection, polling, uncertain receipt, concurrency, revoked credential");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.close());
