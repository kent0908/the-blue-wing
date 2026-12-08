const assert=require("node:assert/strict");
const fs=require("node:fs"),ts=require("typescript");
const old=require.extensions[".ts"];
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {tariffFor,tariffs,actualRetailCredits,reserveRetailCredits,chargeUnits}=require("../lib/retailMeter.ts");
if(old)require.extensions[".ts"]=old;else delete require.extensions[".ts"];
const at=new Date("2026-12-08T03:00:00Z");
const a=(id,spec,usage={},date=at)=>actualRetailCredits(tariffFor(id),spec,{usage},date);
const reserve=(id,spec)=>reserveRetailCredits(tariffFor(id),spec,at);
const privateFile=process.env.BLUEWING_ACCOUNT_POINTS_FIXTURE;
if(privateFile)Object.assign(tariffs,JSON.parse(fs.readFileSync(privateFile,"utf8")));
assert.equal(Object.keys(tariffs).length,privateFile?142:123);
let lines=0,tiers=0;
for(const t of Object.values(tariffs))for(const r of t.tiers){
  tiers++;assert.ok(Object.keys(r.meters).length);
  for(const [unit,[price,scale]] of Object.entries(r.meters)){
    lines++;assert.equal(chargeUnits(r,{[unit]:Number(scale)}),Math.ceil(Number((Number(price)*(r.inCredits?1:400)).toFixed(9))));
  }
}
const dream="Dola-Seedream-5.5";
assert.equal(a(dream,{size:"1024x1024"}),8);
assert.equal(a(dream,{size:"2048x2048"}),14);
assert.equal(a(dream,{size:"3840x2160"}),32);
assert.equal(a(dream,{size:"2160x3840",references:1}),35);
assert.equal(a(dream,{size:"2160x3840",references:1,imageCount:2}),67);
assert.equal(a(dream,{size:"1.5K"}),null);
const pointTier={name:"points",inCredits:true,when:[],meters:{"Image Generation":["2.2",1],"Input Image Count":["0.7",1]}};
assert.equal(chargeUnits(pointTier,{"Image Generation":2,"Input Image Count":1}),6);
const gpt="gpt-5.4";
assert.equal(a(gpt,{}, {prompt_tokens:100000,completion_tokens:10000,prompt_tokens_details:{cached_tokens:50000},completion_tokens_details:{reasoning_tokens:9000}}),115);
assert.equal(a(gpt,{}, {prompt_tokens:272000,completion_tokens:0}),544);
assert.equal(a(gpt,{}, {prompt_tokens:100,completion_tokens:1,prompt_tokens_details:{cached_tokens:101}}),null);
assert.equal(a(gpt,{}, {prompt_tokens:100}),null);
assert.equal(a("deepseek-v4.1-flash",{}, {prompt_tokens:1000000,completion_tokens:0}),120);
assert.equal(a("deepseek-v4.1-flash",{}, {prompt_tokens:1000000,completion_tokens:0},new Date("2026-12-06T03:00:00Z")),60);
assert.equal(a("SIRAYA-Seedance-2.5",{resolution:"720p",videoInput:true},{completion_tokens:1000000}),2560);
assert.equal(a("SIRAYA-Seedance-2.5",{resolution:"720p",videoInput:false},{completion_tokens:1000000}),4280);
assert.equal(a("kling-3.0",{resolution:"1080p",audio:false,seconds:5}),null);
assert.equal(a("kling-3.0",{resolution:"1080p",audio:true,seconds:5}),336);
assert.equal(a("gpt-image-2",{}, {input_tokens:1000,output_tokens:2000,input_tokens_details:{image_tokens:500,text_tokens:500}}),27);
assert.equal(a("gpt-image-2",{}, {input_tokens:1000,output_tokens:2000,input_tokens_details:{image_tokens:500,cached_tokens:500}}),null);
assert.ok(reserve(gpt,{maxTokens:1000,inputBound:500})>0);
assert.equal(reserve(dream,{size:"4K",imageCount:1,references:1}),35);
assert.ok(reserve("SIRAYA-Seedance-2.5",{resolution:"4k",seconds:5})>reserve("SIRAYA-Seedance-2.5",{resolution:"720p",seconds:5}));
console.log("PASS:",Object.keys(tariffs).length,"models,",tiers,"tiers,",lines,"meter prices and settlement cases");
