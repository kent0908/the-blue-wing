// Isolated PostgreSQL and real business library, graph, runner and preflight code.
const {PGlite}=require("@electric-sql/pglite");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),ts=require("typescript");
const sql=new PGlite(),cache=new Map();
function load(file){
  file=path.resolve(file);
  if(cache.has(file))return cache.get(file);
  const m={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  function resolve(key){
    if(key==="server-only")return {};
    if(key==="./db")return {sql};
    if(key.startsWith("@/"))return load(key.slice(2)+".ts");
    if(key.startsWith("."))return load(path.resolve(path.dirname(file),key+".ts"));
    return require(key);
  }
  new Function("require","module","exports",code)(resolve,m,m.exports);
  cache.set(file,m.exports);return m.exports;
}
(async()=>{
  const {getGrant,studioLibrary,changeLibrary}=load("lib/businessStudioLibrary.ts");
  const {randomUUID}=require("node:crypto"),a=randomUUID(),b=randomUUID(),c=randomUUID(),image=randomUUID();
  await sql.exec("create table users(id bigint,status text,email_verified boolean,birth_date date,adult_confirmed_at timestamptz);create table business_accounts(id uuid primary key,user_id bigint,company_name text,status text);create table business_asset_uploads(id uuid primary key,account_id uuid,user_id bigint,filename text,media_type text,blob_etag text)");
  const migration=fs.readFileSync("scripts/business-production-library.sql","utf8");
  await sql.exec(migration);await sql.exec(migration);
  for(const [i,id] of [a,b,c].entries()){
    await sql.query("insert into users values($1,'active',true,'1994-02-03',now())",[i+1]);
    await sql.query("insert into business_accounts values($1,$2,'Blue Wing','approved')",[id,i+1]);
  }
  await sql.query("insert into business_asset_uploads values($1,$2,1,'sample.jpg','image','e')",[image,a]);
  const items=["image1","video2","cast:"+image];
  for(const id of [a,b])await changeLibrary(id,{action:"import",items});
  assert.deepEqual((await studioLibrary(a)).items.sort(),items.sort());
  assert.deepEqual((await studioLibrary(b)).items.sort(),["image1","video2"]);
  await changeLibrary(b,{action:"remove",id:"image1"});
  assert.equal((await studioLibrary(a)).items.length,3);
  await assert.rejects(changeLibrary(a,{action:"favorite",id:"unknown"}));
  const share={action:"share",recipient:b,id:image};
  await assert.rejects(changeLibrary(c,share));
  await sql.exec("update users set birth_date='2020-01-01' where id=2");
  await assert.rejects(changeLibrary(a,share));
  await sql.exec("update users set birth_date='1990-01-01' where id=2");
  await changeLibrary(a,share);await changeLibrary(a,share);
  const {shares}=await studioLibrary(b);
  assert.equal(shares.length,1);
  const id=shares[0].id;
  assert.equal((await getGrant(b,id)).asset_id,image);
  await assert.rejects(getGrant(c,id));await assert.rejects(getGrant(a,id));
  await sql.exec("update users set birth_date=null,adult_confirmed_at=null where id=1");
  await assert.rejects(getGrant(b,id));assert.equal((await studioLibrary(b)).shares.length,0);
  await sql.exec("update users set adult_confirmed_at=now() where id=1;update business_accounts set status='suspended' where user_id=1");
  await assert.rejects(getGrant(b,id));
  await sql.exec("update business_accounts set status='approved' where user_id=1");
  await changeLibrary(c,{action:"revoke",id});
  await getGrant(b,id);
  await changeLibrary(a,{action:"revoke",id});await assert.rejects(getGrant(b,id));
  await changeLibrary(a,share);await sql.exec("delete from business_asset_uploads");
  assert.equal((await studioLibrary(b)).shares.length,0);
  assert.equal((await studioLibrary(a)).items.length,2);
  console.log("PASS PostgreSQL sync, foreign assets, owner age/status, recipient age, revocation, deletion");
  const {appNodes}=load("lib/canvas/businessAppNodes.ts");
  const {validateBusinessWorkflowGraph,hasStudioApp}=load("lib/businessWorkflows.ts");
  const {createBusinessCanvasRunner}=load("lib/canvas/businessEngine.ts");
  const {assertBusinessCanvasPreflight}=load("lib/canvas/businessPreflight.ts");
  const {models}=load("lib/businessModelCatalog.ts").buildBusinessModelCatalog({data:["gpt-4.1-mini","gpt-image-2.6-flare","SIRAYA-Seedance-2.6"].map(id=>({id}))});
  const apps=appNodes("zh-Hant",models);
  assert.equal(apps.length,10);
  for(const {id,type,data} of apps){
    const node={id,type,data,x:0,y:0,status:"idle"};
    const graph={nodes:[node],edges:[]};
    assert(hasStudioApp(validateBusinessWorkflowGraph(graph)));
    if(type==="text"){
      assert.throws(()=>assertBusinessCanvasPreflight(graph,[id],models,{}));
      node.data.text="A bird flies over the sea.";
      assertBusinessCanvasPreflight(graph,[id],models,{});
      const run=createBusinessCanvasRunner({models,copy:{},fetcher:async(url,r)=>{
        assert.equal(r.headers["x-blue-wing-app"],"1");
        assert(JSON.parse(r.body).parameters.prompt.includes(node.data.text));
        return Response.json({generation:{id:randomUUID(),status:"completed",text:"A long take."}});
      }});
      assert.equal((await run(node,{})).text,"A long take.");
    }else{
      const order=[id];
      if(id!=="image2"){
        assert.throws(()=>assertBusinessCanvasPreflight(graph,[id],models,{}));
        const refs=(id==="transition"?[image,b]:[image]).map(uploadId=>({uploadId}));
        graph.nodes.unshift({id:"source",type:"loadImage",data:{items:[],businessItems:refs},x:0,y:0,status:"idle"});
        graph.edges.push({id:"link",fromNode:"source",fromPort:"out",toNode:id,toPort:"image"});
        order.unshift("source");
      }
      assertBusinessCanvasPreflight(graph,order,models,{});
      const run=createBusinessCanvasRunner({models,copy:{},fetcher:async(url,r)=>{
        const params=JSON.parse(r.body).parameters;
        assert.equal(r.headers["x-blue-wing-app"],"1");
        assert.equal(params.businessAssetIds?.length??0,id==="transition"?2:id==="image2"?0:1);
        if(type==="video")assert.equal(params.mode,id==="transition"?"first-last-frame":"image-to-video");
        return Response.json({generation:{id:randomUUID(),status:"completed",images:[{url:"mock.png"}],videoUrl:"mock.mp4"}});
      }});
      const inputs=order.length===1?{}:{image:{output:await run(graph.nodes[0],{})}};
      assert.equal((await run(node,inputs)).kind,type);
    }
  }
  console.log("PASS 10 app graphs, missing inputs, text call and output");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>sql.close());
