/* Actual B upload/source helpers and routes; Blob, PostgreSQL and provider I/O are deterministic fixtures. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),sharp=require('sharp');
const root=path.resolve(__dirname,'..'),cache=new Map(),rows=new Map(),blobs=new Map();
const account='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',credential='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',rotated='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ownKey='sk-fixture-owned-12345678901234',originalFetch=global.fetch;
const oldEncryption=process.env.BYOK_ENCRYPTION_KEY,oldBlob=process.env.BLOB_READ_WRITE_TOKEN;
let approved=true,revoked=false,adult=true,verified=true,currentCredential=credential,providerCalls=0,lastSource='',upstreamMode='',blobReads=0,authUserId=7;
let png, blobDeleteFailure=false, transactionRows=null;
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const clone=value=>value?JSON.parse(JSON.stringify(value)):value;
function live(){return approved&&!revoked&&verified;}
function matches(row,user,aid){return row&&Number(row.user_id)===user&&row.account_id===aid&&approved;}
async function query(q,p=[]){
  q=q.replace(/\s+/g,' ').toLowerCase();
  if(q==='begin'){transactionRows=new Map([...rows].map(([id,row])=>[id,clone(row)]));return{rows:[]};}
  if(q==='commit'){transactionRows=null;return{rows:[]};}
  if(q==='rollback'){if(transactionRows){rows.clear();for(const [id,row] of transactionRows)rows.set(id,row);}transactionRows=null;return{rows:[]};}
  if(q.startsWith('delete from business_seedance_registrations')){assert.equal(p[0],7);assert.equal(p[1],account);assert(q.includes("credential_id=$3 and provider_asset_id=$4"));return {rows:[]};}
  if(q.startsWith('delete from business_asset_uploads')){const row=rows.get(p[0]);if(!matches(row,p[1],p[2])||row.pathname!==p[3]||['registering','processing'].includes(row.status))return{rows:[]};rows.delete(p[0]);return{rows:[{id:p[0]}]};}
  if(q.startsWith('update business_asset_uploads set provider_asset_id=null')){for(const row of rows.values())if(matches(row,p[0],p[1])&&row.credential_id===p[2]&&row.provider_asset_id===p[3]){row.provider_asset_id=null;row.status=row.blob_etag?'active':'failed';}return{rows:[]};}
  if(q.startsWith('select a.id from business_accounts'))return{rows:live()&&p[2]===currentCredential?[{id:account}]:[]};
  if(q.startsWith('select count(*)'))return{rows:[{count:String([...rows.values()].filter(row=>row.account_id===p[0]&&['created','registering','unknown'].includes(row.status)).length)}]};
  if(q.startsWith('insert into business_asset_uploads')){const row={id:p[0],account_id:p[1],user_id:p[2],credential_id:p[3],client_request_id:p[4],pathname:p[5],filename:p[6],content_type:p[7],media_type:p[8],expected_bytes:p[9],blob_etag:null,status:'created',provider_asset_id:null,error_code:null,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString()};rows.set(row.id,row);return{rows:[clone(row)]};}
  if(q.includes('from business_asset_uploads where account_id=$1 and client_request_id=$2'))return{rows:[...rows.values()].filter(row=>row.account_id===p[0]&&row.client_request_id===p[1]).map(clone)};
  if(q.includes('from business_asset_uploads where user_id=$1 and account_id=$2 order by'))return{rows:[...rows.values()].filter(row=>Number(row.user_id)===p[0]&&row.account_id===p[1]).map(clone)};
  if(q.includes('credential_id=$3 and provider_asset_id=$4')&&q.startsWith('select'))return{rows:[...rows.values()].filter(row=>matches(row,p[0],p[1])&&row.credential_id===p[2]&&row.provider_asset_id===p[3]&&row.media_type==='image'&&row.blob_etag).map(clone)};
  if(q.startsWith('update business_asset_uploads set error_code=')){const row=rows.get(p[0]);if(matches(row,p[1],p[2])&&row.status==='created'&&row.credential_id===p[4])row.error_code=p[3];return {rows:[]};}
  if(q.startsWith('update business_asset_uploads t set status=')){const row=rows.get(p[0]);const original=q.includes("set status='active'");if(!matches(row,p[1],p[2])||revoked||row.credential_id!==currentCredential||row.status!==(!original&&p[4]?'active':'created')||row.provider_asset_id)return{rows:[]};row.status=q.startsWith("update business_asset_uploads t set status='active'")?'active':'registering';row.blob_etag=p[3];row.error_code=null;row.content_type=p[original?5:6];row.filename=p[original?6:7];return{rows:[clone(row)]};}
  if(q.startsWith('update business_asset_uploads set status=$2')){const row=rows.get(p[0]);if(!row)return{rows:[]};row.status=p[1];if(q.includes('provider_asset_id=$3')){row.provider_asset_id=p[2];row.error_code=null;}else row.error_code=p[2];return{rows:[clone(row)]};}
  if(q.startsWith('update business_asset_uploads set status=$4')){for(const row of rows.values())if(Number(row.user_id)===p[0]&&row.account_id===p[1]&&row.provider_asset_id===p[2]&&row.credential_id===p[4])row.status=p[3];return{rows:[]};}
  if(q.includes('t.id=any($3::uuid[])'))return{rows:live()&&p[3]===currentCredential?[...rows.values()].filter(row=>Number(row.user_id)===p[0]&&row.account_id===p[1]&&p[2].includes(row.id)).map(row=>({...clone(row),birth_date:adult?'1990-01-01':'2015-01-01',adult_confirmed_at:new Date().toISOString()})):[]};
  if(q.includes('join users u on u.id=t.user_id where t.id=$1')){const row=rows.get(p[0]);return{rows:matches(row,p[1],p[2])&&live()&&[credential,rotated].includes(p[3])?[{...clone(row),birth_date:adult?'1990-01-01':'2015-01-01',adult_confirmed_at:new Date().toISOString()}]:[]};}
  if(q.includes('where t.id=$1 and t.user_id=$2 and t.account_id=$3')){const row=rows.get(p[0]);return{rows:matches(row,p[1],p[2])?[clone(row)]:[]};}
  throw Error('Unhandled fixture SQL: '+q.slice(0,110));
}
const sql={query,connect:async()=>({query,release(){}})};
class NextRequest extends Request{get nextUrl(){return new URL(this.url);}}
let BusinessError;
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private,no-store'}});
const business={
  getBusinessCredential:async(uid,aid)=>uid===7&&aid===account&&live()?{id:currentCredential,apiKey:ownKey}:null,
  requireBusiness:async()=>approved?{user:{id:authUserId},account:{id:account}}:{error:json({error:{code:'business_not_approved'}},403)},
  assertBusinessOrigin:req=>{if(req.headers.get('origin')!==req.nextUrl.origin)throw new BusinessError('invalid_origin',403);},
  readBusinessJson:async req=>req.json(),businessJson:json,businessNoStore:r=>r,
  businessErrorResponse:(_req,error)=>json({error:{code:error.code??'unavailable',message:'Sanitized'}},error.status??503),
};
const blob={
  BlobNotFoundError:require("@vercel/blob").BlobNotFoundError,
  del:async pathname=>{assert.match(pathname,/^business-assets\//);if(blobDeleteFailure)throw Error('unavailable');blobs.delete(pathname);},
  head:async pathname=>{const item=blobs.get(pathname);if(!item)throw new blob.BlobNotFoundError();return{pathname,size:item.bytes.length,contentType:item.mime,etag:item.etag};},
  get:async(pathname,options)=>{
    assert.equal(options.access,'private');assert.equal(options.useCache,false);
    const item=blobs.get(pathname);if(!item)return null;
    const headers=new Headers({'content-type':item.mime,'content-length':String(item.bytes.length)});
    let offset=0, stop=item.bytes.length;
    if(options.headers?.Range==='bytes=0-63'){
      stop=64;headers.set('content-range', `bytes 0-63/${item.bytes.length}`);headers.set('content-length','64');
    }
    return {statusCode:200,headers,blob:{pathname,size:stop,contentType:item.mime,etag:item.etag},stream:new ReadableStream({pull(controller){
      if(offset>=stop){controller.close();return;}
      const next=item.bytes.subarray(offset,Math.min(stop,offset+65536));offset+=next.length;blobReads+=next.length;controller.enqueue(next);
    }})};
  },
};
function load(file){const full=path.resolve(root,file);if(cache.has(full))return cache.get(full).exports;const fixtureModule={exports:{}};cache.set(full,fixtureModule);const code=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;const req=specifier=>{if(specifier==='server-only')return{};if(specifier==='@/lib/business'||specifier==='./business')return business;if(specifier==='@vercel/blob')return blob;if(specifier==='@vercel/blob/client')return{handleUpload:async options=>{const p=options.body.payload;return{clientToken:'fixture-scoped-token',options:await options.onBeforeGenerateToken(p.pathname,p.clientPayload)}}};if(specifier==='./db')return{sql};if(specifier.startsWith('@/'))return load(specifier.slice(2)+'.ts');if(specifier.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(full),specifier+'.ts')));return require(specifier);};new Function('require','module','exports',code)(req,fixtureModule,fixtureModule.exports);return fixtureModule.exports;}
BusinessError=load('lib/businessTypes.ts').BusinessError;
business.BusinessError=BusinessError;
const helper=load('lib/businessAssetUploads.ts'),route=load('app/api/business/provider-assets/upload/route.ts'),single=load('app/api/business/provider-assets/[id]/route.ts');
const provider=load('lib/businessProviderAssets.ts');
async function initialize(n=1,params={}){return helper.initializeBusinessUpload(7,account,{action:'initialize',clientRequestId:uuid(n),name:'blue.png',contentType:'image/png',size:png.length,...params});}
function store(initial,bytes=png,mime='image/png',etag='etag-fixture'){blobs.set(initial.pathname,{bytes,mime,etag});}
function reset(){rows.clear();blobs.clear();approved=verified=adult=true;revoked=false;currentCredential=credential;authUserId=7;providerCalls=blobReads=0;lastSource=upstreamMode='';process.env.BYOK_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64');process.env.BLOB_READ_WRITE_TOKEN='fixture-blob-token';
global.fetch=async(url,init)=>{const parsed=new URL(url);assert.equal(parsed.origin,'https://console-api.siraya.ai');assert.equal(init.headers.Authorization,'Bearer '+ownKey);assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');if(init.method==='POST'){providerCalls++;assert.ok(init.body instanceof FormData);assert.equal(init.headers['Content-Type'],undefined);const file=init.body.get('file');const owned=[...rows.values()].find(row=>row.filename===file.name);assert.ok(owned);assert.equal(init.body.get('assetType'),owned.media_type);assert.equal(file.type,owned.content_type);assert.deepEqual(Buffer.from(await file.arrayBuffer()),blobs.get(owned.pathname).bytes);if(upstreamMode==='network')throw TypeError('secret '+ownKey);if(upstreamMode==='feature')return json({isSuccess:false,error:{code:'FEATURE_INACTIVE',message:ownKey}},403);if(upstreamMode==='timeout')return json({isSuccess:false,error:{code:'UPSTREAM_TIMEOUT',message:ownKey}},504);if(upstreamMode==='reject')return json({isSuccess:false,error:{message:ownKey}},403);if(upstreamMode==='invalid')return new Response('bad json');return json({isSuccess:true,data:{assetId:'asset-fixture-'+providerCalls,status:'processing'}},202);}return json({isSuccess:true,data:{assetId:parsed.pathname.split('/').at(-1),type:'image',name:'blue.png',status:'active',url:'https://secret.invalid'}});};}
const rejected=(promise,code)=>assert.rejects(promise,error=>error instanceof BusinessError&&(!code||error.code===code)&&!error.message.includes(ownKey));
let total=0;async function test(name,fn){reset();await fn();total++;console.log('PASS '+name);}
const request=body=>new NextRequest('https://fixture.invalid/api/business/provider-assets/upload',{method:'POST',headers:{origin:'https://fixture.invalid','content-type':'application/json'},body:JSON.stringify(body)});
(async()=>{
png=await sharp({create:{width:640,height:640,channels:3,background:{r:23,g:110,b:205}}}).png().toBuffer();
await test('Kling 4.5 accepts original PNG and JPEG as ordered frames, with readable private grants',async()=>{
  const {getBusinessDedicatedVideoCapability,buildBusinessDedicatedVideoPayload}=load('lib/businessDedicatedVideo.ts');
  const model='kling-4.5-preview';
  const profile=getBusinessDedicatedVideoCapability(model).referenceImageRules;
  const jpeg=await sharp(png).resize(640,360).jpeg().toBuffer();
  const first=await initialize(),last=await initialize(2,{name:'last.jpg',contentType:'image/jpeg',size:jpeg.length});
  store(first);store(last,jpeg,'image/jpeg');
  for (const frame of [first,last]) await helper.completeBusinessUpload(7,account,frame.upload.id,true);
  const resolve=ids=>helper.resolveBusinessUploadSources(7,account,credential,ids,false,profile);
  const pair=await resolve([first.upload.id,last.upload.id]);
  assert.equal(profile.maxBytes,helper.BUSINESS_UPLOAD_TYPES['image/png'].maxBytes);
  const params={model,prompt:'A paper crane.',seconds:5,resolution:'1080p',mode:'first-last-frame'};
  const wire=buildBusinessDedicatedVideoPayload(params,pair);
  assert.deepEqual(wire.frame_images.map(f=>f.frame_type),['first_frame','last_frame']);
  for(const [index,frame] of wire.frame_images.entries()){
    const token=new URL(frame.image_url).pathname.split('/').at(-1);
    const source=await helper.businessUploadSourceResponse(token);
    assert.deepEqual(Buffer.from(await source.arrayBuffer()),index?jpeg:png);
  }
  const single=buildBusinessDedicatedVideoPayload({...params,mode:'image-to-video'},await resolve([first.upload.id]));
  assert.equal(single.frame_images.length,1);
  assert.equal(single.frame_images[0].frame_type,'first_frame');
  const small=await sharp(png).resize(299,320).png().toBuffer();
  const bad=await initialize(3,{size:small.length});
  store(bad,small);
  await helper.completeBusinessUpload(7,account,bad.upload.id,true);
  await rejected(resolve([bad.upload.id]),'invalid_reference');
  assert.equal(providerCalls,0);
});
await test('an image original can upload, preview and resolve for generation without registering it as a provider asset', async () => {
  const init = await initialize();
  store(init);
  const result = await route.POST(request({action:'complete', uploadId:init.upload.id, originalOnly:true}));
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.upload.status, 'active');
  assert.equal(body.upload.storageReady, true);
  assert.equal(body.upload.asset, undefined);
  assert.equal(providerCalls, 0);
  const preview = await helper.businessUploadPreviewResponse('7', account, init.upload.id);
  assert.equal((await preview.arrayBuffer()).byteLength, png.length);
  const [source] = await helper.resolveBusinessUploadSources('7', account, credential, [init.upload.id], false);
  assert.equal(source.type, 'image');
});
await test('init creates only business paths and retries the same UUID idempotently',async()=>{const a=await initialize(),b=await initialize();assert.equal(a.upload.id,b.upload.id);assert.equal(rows.size,1);assert.match(a.pathname,new RegExp('^business-assets/'+account+'/'));assert.equal(providerCalls,0);assert.ok(!JSON.stringify(a).includes(ownKey));await rejected(initialize(1,{name:'different.png'}),'business_asset_upload_conflict');});
await test('PostgreSQL bigint session strings work through upload routes, preview and private image grants',async()=>{authUserId='7';const response=await route.POST(request({action:'initialize',clientRequestId:uuid(1),name:'blue.png',contentType:'image/png',size:png.length}));assert.equal(response.status,201);const init=await response.json();rows.get(init.upload.id).user_id='7';store(init);const token=await helper.businessUploadTokenOptions('7',account,init.pathname,JSON.stringify({uploadId:init.upload.id}));assert.deepEqual(token.allowedContentTypes,['image/png']);const complete=await route.POST(request({action:'complete',uploadId:init.upload.id}));assert.equal(complete.status,200);assert.equal((await complete.json()).upload.status,'processing');assert.equal((await helper.listBusinessUploads('7',account)).length,1);const preview=await helper.businessUploadPreviewResponse('7',account,init.upload.id);assert.equal((await preview.arrayBuffer()).byteLength,png.length);const refs=await helper.resolveBusinessUploadSources('7',account,credential,[init.upload.id],false);assert.equal(refs.length,1);const source=await helper.businessUploadSourceResponse(new URL(refs[0].url).pathname.split('/').at(-1));assert.equal((await source.arrayBuffer()).byteLength,png.length);});
await test('noncanonical and unsafe bigint IDs fail before storage, registration or source minting',async()=>{for(const id of['0','07',' 7','7 ','7.0','7e0','9007199254740992',9007199254740992,{},null,Infinity,-1]){await rejected(helper.initializeBusinessUpload(id,account,{action:'initialize',clientRequestId:uuid(1),name:'blue.png',contentType:'image/png',size:png.length}));await rejected(helper.resolveBusinessUploadSources(id,account,credential,[],false),'invalid_reference');}assert.equal(rows.size,0);assert.equal(blobReads,0);assert.equal(providerCalls,0);});
await test('ownership, MIME, size, raw URL and pending limits fail before upload or provider calls',async()=>{for(const params of[{contentType:'text/html'},{size:30*1024*1024},{size:-1},{url:'https://evil.invalid'}])await rejected(initialize(1,params));for(let i=1;i<=12;i++)await initialize(i);await rejected(initialize(13),'business_asset_upload_limit');assert.equal(providerCalls,0);});
await test('Blob client tokens pin the exact path, owner, MIME, size and never allow overwrite',async()=>{const init=await initialize();const options=await helper.businessUploadTokenOptions(7,account,init.pathname,JSON.stringify({uploadId:init.upload.id}));assert.deepEqual(options.allowedContentTypes,['image/png']);assert.equal(options.maximumSizeInBytes,png.length);assert.equal(options.allowOverwrite,false);assert.equal(options.addRandomSuffix,false);await rejected(helper.businessUploadTokenOptions(7,account,'assets/7/foreign',JSON.stringify({uploadId:init.upload.id})));await rejected(helper.businessUploadTokenOptions(99,account,init.pathname,JSON.stringify({uploadId:init.upload.id})));currentCredential=rotated;await rejected(helper.businessUploadTokenOptions(7,account,init.pathname,JSON.stringify({uploadId:init.upload.id})));});
function wave(seconds) {
  const size=Math.round(8000*seconds)*2, bytes=Buffer.alloc(size+44);
  bytes.write('RIFF');bytes.writeUInt32LE(size+36,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);
  bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(16000,28);
  bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(size,40);
  return bytes;
}
function mp3(frames) {
  const bytes=Buffer.alloc(frames*384);
  for(let i=0;i<frames;i++)bytes.writeUInt32BE(0xfffb9400,i*384);
  return bytes;
}
async function oldAudio(bytes, mime='audio/mp3') {
  const init=await initialize(1,{name:'voice.mp3',contentType:'audio/mpeg',size:bytes.length});
  store(init,bytes,mime);
  const row=rows.get(init.upload.id);row.expires_at='2025-01-01';
  return {row,recover:(wanOriginal=false)=>route.POST(request({action:'recoverAudio',uploadId:row.id,wanOriginal}))};
}
await test('expired audio resumes in-place, identifies WAV with MP3 labels, serves correct headers and extension',async()=>{
  const {row,recover}=await oldAudio(wave(2));
  await rejected(helper.completeBusinessUpload(7,account,row.id,true),'business_asset_upload_expired');
  assert.equal((await recover(true)).status,200);
  assert.equal(row.filename,'voice.wav');assert.equal(row.content_type,'audio/wav');
  const [ref]=await helper.resolveBusinessWanMediaSources(7,account,credential,[row.id],true,'audio');
  assert.equal(ref.duration,2);assert(ref.url.endsWith('.wav'));
  const response=await helper.businessUploadSourceResponse(new URL(ref.url).pathname.split('/').at(-1));
  assert.equal(response.headers.get('content-type'),'audio/wav');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),wave(2));assert.equal(providerCalls,0);
});
await test('MP3 15.024s frame padding resolves to 15s while long MP3, short or long WAV and corrupt audio save reasons',async()=>{
  const {row,recover}=await oldAudio(mp3(626));
  assert.equal((await recover(true)).status,200);
  const [ref]=await helper.resolveBusinessWanMediaSources(7,account,credential,[row.id],true,'audio');
  assert.equal(ref.duration,15);
  for(const bytes of [mp3(630),wave(15.01),wave(.9),Buffer.alloc(300)]){
    reset();const old=await oldAudio(bytes);const result=await old.recover(true);
    assert.equal(result.status,400);
    const code=bytes.length===300?'audio_format_invalid':'wan_audio_invalid';
    assert.equal((await result.json()).error.code,code);
    assert.equal((await helper.listBusinessUploads(7,account))[0].errorCode,code);
    assert.equal(providerCalls,0);
  }
});
await test('lost audio, retries, ownership and duplicate recovery protect registration',async()=>{
  const {row,recover}=await oldAudio(mp3(840));const saved=blobs.get(row.pathname);
  blobs.delete(row.pathname);assert.equal((await recover()).status,404);assert.equal(row.error_code,'business_asset_upload_missing');
  blobs.set(row.pathname,{...saved,bytes:saved.bytes.subarray(1)});assert.equal((await recover()).status,400);assert.equal(row.error_code,'audio_incomplete');
  blobs.set(row.pathname,saved);authUserId=8;assert.equal((await recover()).status,404);
  authUserId=7;currentCredential=rotated;assert.equal((await recover()).status,409);currentCredential=credential;
  assert.equal(providerCalls,0);await Promise.all([recover(),recover()]);
  assert.equal(providerCalls,1);assert.equal(row.error_code,null);assert.equal(row.status,'processing');
  const other=await initialize(2);
  assert.equal((await route.POST(request({action:'recoverAudio',uploadId:other.upload.id,wanOriginal:false}))).status,400);
});
await test('Seedance registers old video and audio originals once, regardless of reservation expiry',async()=>{
  for(const [n,mime,name] of [[1,'video/mp4','old.mp4'],[2,'audio/wav','old.wav']]) {
    const bytes=n===1?Buffer.alloc(128):wave(2);if(n===1){bytes.writeUInt32BE(24,0);bytes.write('ftypisom',4)}else{bytes.write('RIFF',0);bytes.write('WAVE',8)}
    const init=await initialize(n,{name,contentType:mime,size:bytes.length});store(init,bytes,mime);
    const row=rows.get(init.upload.id);Object.assign(row,{status:'active',blob_etag:'etag-fixture',expires_at:'2026-01-01'});
    const register=()=>route.POST(request({action:'registerMedia',uploadId:init.upload.id}));
    assert.equal((await register()).status,200);assert.equal(row.status,'processing');
    assert.equal((await register()).status,200);assert.equal(providerCalls,n);
  }
});
await test('direct media may exceed the old 4MB function-body limit safely',async()=>{const bytes=Buffer.alloc(5*1024*1024);bytes.writeUInt32BE(24,0);bytes.write('ftypisom',4);const init=await initialize(1,{name:'motion.mp4',contentType:'video/mp4',size:bytes.length});store(init,bytes,'video/mp4');const result=await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(result.upload.status,'processing');assert.equal(providerCalls,1);assert.equal(result.upload.type,'video');});
if (process.env.WAN_VIDEO_FIXTURE) await test('Wan stores and serves a real video without provider registration', async () => {
  const bytes = fs.readFileSync(process.env.WAN_VIDEO_FIXTURE);
  const init = await initialize(1, { name:'motion.mp4', contentType:'video/mp4', size:bytes.length });
  store(init, bytes, 'video/mp4');
  const complete = await route.POST(request({action:'complete',uploadId:init.upload.id,wanOriginal:true}));
  assert.equal(complete.status, 200);
  assert.equal((await complete.json()).upload.status, 'active');
  assert.equal(providerCalls, 0);
  const sources = await helper.resolveBusinessWanMediaSources(7,account,credential,[init.upload.id],true,'video');
  assert(sources[0].duration >= 1 && sources[0].duration <= 15);
  const token = new URL(sources[0].url).pathname.split('/').at(-1);
  assert(token.endsWith('.mp4'));
  const response = await helper.businessUploadSourceResponse(token);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  const preview = await helper.businessUploadPreviewResponse(7,account,init.upload.id,undefined,'bytes=0-63');
  assert.equal(preview.status,206);
  assert.equal(preview.headers.get('content-range'),`bytes 0-63/${bytes.length}`);
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()),bytes.subarray(0,64));
  await rejected(helper.businessUploadPreviewResponse(99,account,init.upload.id),'not_found');
  await rejected(helper.resolveBusinessWanMediaSources(99,account,credential,[init.upload.id],false,'video'),'invalid_reference');
  adult=false;
  await rejected(helper.businessUploadSourceResponse(token),'not_found');
});
if (process.env.WAN_AUDIO_DIR) await test('Wan stores and serves real WAV and MP3 without provider registration', async () => {
  for (const [name, type] of [['neutral-sound.wav','audio/wav'], ['neutral-sound.mp3','audio/mpeg']]) {
    reset();
    const bytes = fs.readFileSync(path.join(process.env.WAN_AUDIO_DIR, name));
    const init = await initialize(1, { name, contentType: type, size: bytes.length });
    store(init, bytes, type);
    const complete = await route.POST(request({action:'complete',uploadId:init.upload.id,wanOriginal:true}));
    assert.equal(complete.status, 200);
    assert.equal((await complete.json()).upload.status, 'active');
    assert.equal(providerCalls, 0);
    const [audio] = await helper.resolveBusinessWanMediaSources(7,account,credential,[init.upload.id],true,'audio');
    assert.equal(audio.type,'audio');
    assert.ok(audio.duration >= 2 && audio.duration < 2.2);
    const token = new URL(audio.url).pathname.split('/').at(-1);
    assert.ok(token.endsWith(name.slice(-4)));
    const response = await helper.businessUploadSourceResponse(token);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
  }
});
await test('complete verifies bytes then registers once under concurrent calls',async()=>{const init=await initialize();store(init);const results=await Promise.all([helper.completeBusinessUpload(7,account,init.upload.id),helper.completeBusinessUpload(7,account,init.upload.id)]);assert.equal(providerCalls,1);assert.ok(results.some(r=>r.upload.status==='processing'));await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(providerCalls,1);assert.equal(rows.get(init.upload.id).provider_asset_id,'asset-fixture-1');});
await test('forged file types, mismatched metadata and missing files fail before registration',async()=>{for(const mode of['html','size','mime','missing']){reset();const init=await initialize();if(mode!=='missing')store(init,mode==='html'?Buffer.from('<html>bad</html>'):mode==='size'?Buffer.concat([png,Buffer.from('x')]):png,mode==='mime'?'text/html':'image/png');await rejected(helper.completeBusinessUpload(7,account,init.upload.id));assert.equal(providerCalls,0);}});
await test('unknown network outcomes are durable and never repeat a registration POST',async()=>{const init=await initialize();store(init);upstreamMode='network';const first=await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(first.upload.status,'unknown');assert.equal(first.upload.errorCode,'business_asset_upload_uncertain');assert.ok(!JSON.stringify(first).includes(ownKey));upstreamMode='';await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(providerCalls,1);});
await test('definite provider refusal preserves the private original and is not replayed',async()=>{const init=await initialize();store(init);upstreamMode='reject';const result=await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(result.upload.status,'failed');assert.equal(result.upload.storageReady,true);assert.equal(result.upload.errorCode,'business_asset_permission_denied');await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(providerCalls,1);});
await test('known API rejection remains specific without exposing provider prose',async()=>{const init=await initialize();store(init);upstreamMode='feature';const result=await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(result.upload.errorCode,'business_asset_feature_inactive');assert.equal(result.upload.status,'failed');assert.equal(result.upload.storageReady,true);assert.ok(!JSON.stringify(result).includes(ownKey));});
await test('provider timeout retains uncertainty and cannot submit twice',async()=>{const init=await initialize();store(init);upstreamMode='timeout';const result=await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(result.upload.status,'unknown');assert.equal(result.upload.errorCode,'business_asset_upload_uncertain');await helper.completeBusinessUpload(7,account,init.upload.id);assert.equal(providerCalls,1);});
await test('expired incomplete upload is shown as expired while completed originals remain usable',async()=>{const init=await initialize();rows.get(init.upload.id).expires_at=new Date(Date.now()-1).toISOString();const list=await helper.listBusinessUploads(7,account);assert.equal(list[0].status,'expired');assert.equal(list[0].errorCode,'business_asset_upload_expired');await rejected(helper.completeBusinessUpload(7,account,init.upload.id),'business_asset_upload_expired');assert.equal(providerCalls,0);rows.get(init.upload.id).status='active';rows.get(init.upload.id).blob_etag='etag-fixture';assert.equal((await helper.listBusinessUploads(7,account))[0].status,'active');});
await test('generic image sources are owned HTTPS grants and are reverified before billing',async()=>{const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);const refs=await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false);assert.equal(refs[0].type,'image');assert.match(refs[0].url,/^https:\/\/thebluewing.studio\/api\/business\/provider-assets\/source\//);assert.ok(!refs[0].url.includes(ownKey));const token=new URL(refs[0].url).pathname.split('/').at(-1);const response=await helper.businessUploadSourceResponse(token);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('content-type'),'image/png');assert.equal((await response.arrayBuffer()).byteLength,png.length);blobs.get(init.pathname).etag='changed';await rejected(helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false),'invalid_reference');await rejected(helper.businessUploadSourceResponse(token),'not_found');});
await test('Seedance source limit verifies and grants thirty private uploads',async()=>{
  const original=await initialize();store(original);await helper.completeBusinessUpload(7,account,original.upload.id);
  const source=rows.get(original.upload.id);
  const ids=Array.from({length:30},(_,i)=>uuid(i+100));
  for(const id of ids){const pathname=source.pathname.replace(source.id,id);rows.set(id,{...source,id,pathname});blobs.set(pathname,blobs.get(source.pathname));}
  await rejected(helper.resolveBusinessUploadSources(7,account,credential,ids,false),'invalid_reference');
  const results=await helper.resolveBusinessUploadSources(7,account,credential,ids,false,undefined,30);
  assert.equal(results.length,30);assert.equal(new Set(results.map(ref=>ref.url)).size,30);
  await rejected(helper.resolveBusinessUploadSources(7,account,credential,[...ids,original.upload.id],false,undefined,30),'invalid_reference');
  assert.equal(providerCalls,1);
});
await test('server-only model profiles enforce byte, MIME and decoded dimensions',async()=>{const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);const profile={minSide:400,maxBytes:20*1024*1024,mimeTypes:['image/png','image/jpeg','image/webp']};assert.equal((await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false,profile)).length,1);for(const constraints of[{...profile,minSide:800},{...profile,maxBytes:png.length-1},{...profile,mimeTypes:['image/jpeg']}])await rejected(helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false,constraints),'invalid_reference');assert.equal(providerCalls,1);});
await test('truncated images with valid header metadata fail full decoding before registration',async()=>{const bytes=png.subarray(0,Math.floor(png.length/2));assert.equal((await sharp(bytes).metadata()).width,640);const init=await initialize(1,{size:bytes.length});store(init,bytes);await rejected(helper.completeBusinessUpload(7,account,init.upload.id));assert.equal(providerCalls,0);});
await test('private source grants reject tampering, expiry, revoked keys and suspended accounts',async()=>{const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);const granted=await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false);const token=new URL(granted[0].url).pathname.split('/').at(-1);await rejected(helper.businessUploadSourceResponse(token.slice(0,20)+(token[20]==='A'?'B':'A')+token.slice(21)),'not_found');approved=false;await rejected(helper.businessUploadSourceResponse(token),'not_found');approved=true;revoked=true;await rejected(helper.businessUploadSourceResponse(token),'not_found');revoked=false;const now=Date.now;Date.now=()=>now()+3601000;try{await rejected(helper.businessUploadSourceResponse(token),'not_found');}finally{Date.now=now;}});
await test('adult image source grants check age at creation and again at access',async()=>{const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);adult=false;await rejected(helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],true),'invalid_reference');adult=true;const refs=await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],true);adult=false;await rejected(helper.businessUploadSourceResponse(new URL(refs[0].url).pathname.split('/').at(-1)),'not_found');});
await test('generic sources reject duplicates, foreign UUIDs, wrong types and more than 16',async()=>{const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);for(const ids of[[init.upload.id,init.upload.id],[uuid(999)],Array.from({length:17},(_,i)=>uuid(i+1))])await rejected(helper.resolveBusinessUploadSources(7,account,credential,ids,false),'invalid_reference');await rejected(helper.resolveBusinessUploadSources(99,account,credential,[init.upload.id],false),'invalid_reference');rows.get(init.upload.id).media_type='video';await rejected(helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false),'invalid_reference');});
await test('key rotation blocks unfinished upload finalization but preserves already issued nonrevoked grants',async()=>{const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);const granted=await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false);const token=new URL(granted[0].url).pathname.split('/').at(-1);currentCredential=rotated;const response=await helper.businessUploadSourceResponse(token);assert.equal(response.status,200);await response.arrayBuffer();const second=await initialize(2);store(second);currentCredential=credential;await rejected(helper.completeBusinessUpload(7,account,second.upload.id),'credential_changed');});
await test('single provider refresh uses the current key and omits signed URLs',async()=>{const response=await single.GET(new NextRequest('https://fixture.invalid/api/business/provider-assets/a-1'),{params:Promise.resolve({id:'a-1'})});const body=await response.json();assert.equal(body.asset.status,'active');assert.ok(!JSON.stringify(body).includes('secret.invalid'));assert.ok(!JSON.stringify(body).includes(ownKey));});
await test('upload routes require current business approval and same origin',async()=>{approved=false;assert.equal((await route.POST(request({action:'initialize'}))).status,403);approved=true;const cross=new NextRequest('https://fixture.invalid/api/business/provider-assets/upload',{method:'POST',headers:{origin:'https://evil.invalid','content-type':'application/json'},body:'{}'});assert.equal((await route.POST(cross)).status,403);assert.equal(providerCalls,0);});
await test('deletion checks the origin and account, removes one pending upload, and leaves the provider copy alone',async()=>{
  const [pending,other]=[await initialize(),await initialize(2)];
  store(pending);
  rows.get(pending.upload.id).provider_asset_id='asset-copy';
  const remove=(origin='https://fixture.invalid')=>route.DELETE(new NextRequest('https://fixture.invalid/api/business/provider-assets/upload',{method:'DELETE',headers:{origin,'content-type':'application/json'},body:JSON.stringify({uploadId:pending.upload.id})}));
  assert.equal((await remove('https://evil.invalid')).status,403);
  authUserId=99;assert.equal((await remove()).status,404);
  authUserId=7;assert.equal((await remove()).status,200);
  assert.equal(rows.has(other.upload.id),true);
  assert.equal(rows.has(pending.upload.id),false);
  assert.equal(blobs.has(pending.pathname),false);
  assert.equal(providerCalls,0);
});
await test('deleting an original in use by registration is blocked and a storage error preserves its record',async()=>{
  const init=await initialize();store(init);rows.get(init.upload.id).status='processing';
  await rejected(helper.deleteBusinessUpload(7,account,init.upload.id),'business_asset_delete_busy');
  rows.get(init.upload.id).status='active';
  blobDeleteFailure=true;
  try{await rejected(helper.deleteBusinessUpload(7,account,init.upload.id),'business_asset_delete_failed');}finally{blobDeleteFailure=false;}
  assert.equal(rows.has(init.upload.id),true);assert.equal(blobs.has(init.pathname),true);
});
await test('provider deletion requires HTTP 204 and retains the linked business original',async()=>{
  const init=await initialize();store(init);await helper.completeBusinessUpload(7,account,init.upload.id);
  const row=rows.get(init.upload.id);const id=row.provider_asset_id;
  const sibling=await initialize(2);Object.assign(rows.get(sibling.upload.id),{provider_asset_id:id,credential_id:rotated});
  let status=404;
  global.fetch=async(url,init)=>{assert.equal(url,`https://console-api.siraya.ai/extapi/v1/assets/${id}`);assert.equal(init.headers.Authorization,'Bearer '+ownKey);assert.equal(init.method,'DELETE');assert.equal(init.redirect,'error');return new Response(null,{status});};
  const remove=()=>single.DELETE(new NextRequest(`https://fixture.invalid/api/business/provider-assets/${id}`,{method:'DELETE',headers:{origin:'https://fixture.invalid'}}),{params:Promise.resolve({id})});
  assert.equal((await remove()).status,404);assert.equal(row.provider_asset_id,id);
  status=204;assert.equal((await remove()).status,200);
  assert.equal(row.provider_asset_id,null);assert.equal(row.status,'active');assert.equal(blobs.has(init.pathname),true);
  assert.equal(rows.get(sibling.upload.id).provider_asset_id,id);
});
await test('Seedance rejects the same linked asset twice and previews only its owned original',async()=>{
  const init=await initialize();
  store(init);
  const completed=await helper.completeBusinessUpload(7,account,init.upload.id);
  const id=completed.upload.asset.id;
  const readsBefore=blobReads;
  await rejected(helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false,undefined,16,[id]),'duplicate_seedance_reference');
  assert.equal(blobReads,readsBefore);
  const canvas=await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false,undefined,16,[],ownKey);
  assert.deepEqual(canvas,[{type:'image',url:'asset://'+id}]);
  const generic=await helper.resolveBusinessUploadSources(7,account,credential,[init.upload.id],false);
  assert.ok(generic[0].url.startsWith('https://'));
  assert.equal(await helper.businessRegisteredImagePreview(7,account,rotated,id,new AbortController().signal),null);
  assert.equal(await helper.businessRegisteredImagePreview(8,account,credential,id,new AbortController().signal),null);
  const preview=await helper.businessRegisteredImagePreview(7,account,credential,id,new AbortController().signal);
  assert.equal((await preview.arrayBuffer()).byteLength,png.length);
});
await test('register helper cannot forward caller URLs, keys, query strings or arbitrary origins',async()=>{for(const url of['https://evil.invalid/file','https://thebluewing.studio/api/assets/1/raw','https://thebluewing.studio/api/business/provider-assets/source/'+('a'.repeat(90))+'?x=1'])await rejected(provider.registerBusinessProviderAsset({url,type:'image',name:'safe.png'},{apiKey:ownKey}),'invalid_reference');assert.equal(providerCalls,0);});
console.log(`business asset uploads: ${total} passed; zero real provider, Blob, SQL or paid generation calls.`);
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{global.fetch=originalFetch;if(oldEncryption===undefined)delete process.env.BYOK_ENCRYPTION_KEY;else process.env.BYOK_ENCRYPTION_KEY=oldEncryption;if(oldBlob===undefined)delete process.env.BLOB_READ_WRITE_TOKEN;else process.env.BLOB_READ_WRITE_TOKEN=oldBlob;});
