// Run the real account and age gates, with the session and storage supplied by fixtures.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),ts=require("typescript");
const {NextRequest,NextResponse}=require("next/server");
let user,status,reads=0;
const id="11111111-1111-4111-8111-111111111111";
const now=new Date();
const sql=async()=>({rows:status?[{id,status,user_id:7,created_at:now,updated_at:now}]:[]});
sql.query=async(text,params)=>{
  if(text.includes('id=any')){
    assert.deepEqual(params,[id,7,[id]]);reads++;
    assert.match(text,/account_id=\$1 and user_id=\$2/);
    return {rows:[{uploadId:id,name:'Summer'}]};
  }
  assert.deepEqual(params,[id,7]);reads++;
  assert.match(text,/a.account_id=w.account_id and a.user_id=w.user_id/);
  return {rows:[]};
};
const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file);
  const module={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  function resolve(key){
    if(key==='server-only'||key==='./businessSecrets')return {};
    if(key==='./apiauth')return {requireUser:async()=>user?{user}:{error:NextResponse.json({},{status:401})}};
    if(key.endsWith('/db'))return {sql};
    if(key.endsWith('/i18n/server'))return {localeFromRequest:()=>"zh-Hant"};
    if(key.startsWith('@/'))return load(path.resolve(key.slice(2)+'.ts'));
    if(key.startsWith('.'))return load(path.resolve(path.dirname(file),key+'.ts'));
    return require(key);
  }
  new Function("require","module","exports",code)(resolve,module,module.exports);
  cache.set(file,module.exports);return module.exports;
}
const library=load(path.resolve('app/api/business/production/library/route.ts'));
const route=load(path.resolve('app/api/business/production/route.ts'));
const {validateBusinessWorkflowGraph}=load(path.resolve('lib/businessWorkflows.ts'));
const {storyboard}=load(path.resolve('lib/canvas/businessStoryboard.ts'));
const {plannerCatalog}=load(path.resolve('lib/canvas/workflowAgent.ts'));
const {buildBusinessModelCatalog}=load(path.resolve('lib/businessModelCatalog.ts'));
const {models}=buildBusinessModelCatalog({data:['gpt-image-2.6-flare','kling-4.5-preview'].map(id=>({id}))});
const catalog=plannerCatalog(models,models);
const adult={id:7,birth_date:"1991-01-01",adult_confirmed_at:now};
(async()=>{
for(const [session,account,expected] of [[null,null,401],[adult,null,403],[adult,"pending",403],[adult,"suspended",403],[{id:7,role:"admin"},"approved",403],[{...adult,birth_date:"2020-01-01"},"approved",403],[adult,"approved",200]]){
 user=session;status=account;
 if(expected!==200){
   for(const method of ["GET","POST"]){
     const denied=await library[method](new NextRequest('https://example.invalid/api/business/production/library',{method}));
     assert.equal(denied.status,expected);assert.match(denied.headers.get("cache-control"),/no-store/);
   }
 }
 for(const view of ['gallery','cast']){
   const r=await route.GET(new NextRequest('https://example.invalid/api/business/production?view='+view));
   assert.equal(r.status,expected);
   assert.match(r.headers.get('cache-control'),/no-store/);
   const data=await r.json();
   if(expected!==200){assert.equal(reads,0);assert(!data.samples&&!data.cast);continue;}
   if(view==='gallery'){
     assert.equal(data.samples.length,3);
     for(const sample of data.samples){
       const {graph}=storyboard(sample.name,sample.look,sample.scenes.map((scene,i)=>({scene,camera:'Slow pan',seconds:5,useCast:i!==1})),catalog.image[0].id,catalog.video[0].id,'16:9',catalog,{uploadId:id,name:'Summer'});
       assert.equal(validateBusinessWorkflowGraph(graph).edges.length,5);
     }
   }
 }
}
assert.equal(reads,1);
const pinned=await route.GET(new NextRequest('https://example.invalid/api/business/production?view=cast&pinned='+id+','+id+',invalid'));
assert.deepEqual((await pinned.json()).cast,[{uploadId:id,name:"Summer"}]);
assert.equal(reads,3);
console.log('PASS private production gallery, approval and age checks, graph validation, no unauthorized cast reads');
})().catch(e=>{console.error(e);process.exitCode=1});
