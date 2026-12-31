// Local regression matrix. No upstream submissions, sessions or payment calls.
const assert = require("node:assert/strict");
const fs = require("node:fs"), ts = require("typescript");
require.extensions[".ts"] = (mod,file) => mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText,file);
const {publicCatalog} = require("../lib/publicPicker");
const {newestFirst} = require("../lib/modelNew");
const {getGenerationModes,buildVideoModePayload} = require("../lib/generationModes");
const {studioVideo,studioVideoPayload} = require("../lib/studioVideo");
const {tariffFor,actualRetailCredits,reserveRetailCredits} = require("../lib/retailMeter");
const {modalityOf,creditsFromRateCard} = require("../lib/pricing");
const {getImageModel,sizeOptionsFor} = require("../lib/imageModels");
const {buildBusinessModelCatalog} = require("../lib/businessModelCatalog");
const ids = ["SIRAYA-Seedance-2.6","kling-4.5-preview","magi-2","happywan","happywan-prime","gemini-omni-1.1-flash-preview","gpt-image-2.6-flare","gpt-image-2.6-sunburst","gpt-image-2.5-flare","gemini-nano-banana-2.1","gemini-nano-banana-3","kling-image-4.0","kling-image-4.0-long","SIRAYA-Seedance-2.6-flash"];
const models = ids.map(id => ({id,modality:modalityOf(id)}));
const rates = models.map(({id}) => ({modelId:id,modality:tariffFor(id).modality,metered:true}));
const list = newestFirst(publicCatalog([...models].reverse(),rates));
assert.equal(list.length,ids.length);
assert(list.every(m=>m.available));
assert(!publicCatalog(models,[]).some(m=>m.available));
assert.deepEqual(list.filter(m=>m.modality==="video").slice(0,4).map(m=>m.id),[ids.at(-1),...ids.slice(0,3)]);
const business = buildBusinessModelCatalog({data:models});
assert.equal(business.models.length,ids.length,JSON.stringify(business.unavailableModels));
let combinations = 0;
for (const {id:model,modality} of models) {
  assert.equal(business.models.find(m=>m.id===model).modality,modality);
  const tariff=tariffFor(model);
  const quote=spec=>{
    const q=creditsFromRateCard(rates,model,spec);
    assert(Number.isSafeInteger(q) && q>0,model+JSON.stringify(spec));
    assert.equal(q,reserveRetailCredits(tariff,spec));
    combinations++;
  };
  if (modality==="image") {
    assert(getImageModel(model),model);
    for (const size of sizeOptionsFor(model)) quote({size,imageCount:1,references:1});
    continue;
  }
  const caps=studioVideo(model);
  for (const resolution of caps.resolutions) for (const seconds of [caps.minSeconds,5,caps.maxSeconds]) {
    const p={model,resolution,seconds,prompt:"A paper bird in the wind",aspect_ratio:"16:9"};
    quote({...p,videoInput:false,audio:true});
    for (const {id:mode} of getGenerationModes(model,"video").filter(m=>m.enabled)) {
      const frames=mode==="image-to-video"?1:mode==="first-last-frame"?2:0;
      const count=frames || (mode==="subject-reference"?caps.maxReferenceImages:0);
      const refs=Array.from({length:count},(_,i)=>({type:"image",url:"https://thebluewing.studio/test/"+i+".png"}));
      const wire=studioVideoPayload(p,mode,refs);
      assert.equal(wire.model,model);assert.equal(wire.seconds,seconds);assert.equal(wire.resolution,resolution);
      assert.equal(wire.async,true);
      assert.equal(wire.frame_images?.length??0,frames);
      assert.equal(wire.input_references?.length??0,count-frames);
      if(caps.family==="omni") assert(!("generate_audio" in wire || "watermark" in wire || "reference_task_type" in wire));
      if(caps.family==="kling4.5" && frames) assert(!("aspect_ratio" in wire));
      assert.doesNotThrow(()=>buildVideoModePayload({...p,mode,...(frames?{imageUrls:refs.map(r=>r.url)}:{references:refs})}));
    }
    assert.throws(()=>studioVideoPayload({...p,seconds:-1},"text-to-video",[]));
    assert.throws(()=>studioVideoPayload(p,"subject-reference",[{type:"video",url:"https://example.org/test.mp4"}]));
    assert.throws(()=>studioVideoPayload(p,"first-last-frame",[]));
  }
}
const cost=(i,spec,usage={})=>actualRetailCredits(tariffFor(ids[i]),spec,{usage},new Date());
assert.equal(cost(0,{resolution:"4k",videoInput:false},{completion_tokens:1563300}),3127);
assert.equal(cost(1,{resolution:"1080p",seconds:10}),984);
assert.equal(cost(2,{resolution:"1080p",seconds:5}),160);
assert.equal(cost(5,{}, {completion_tokens:10000}),null);
assert.equal(cost(5,{}, {prompt_tokens:0,completion_tokens:10000,completion_tokens_details:{video_tokens:10000}}),70);
assert.equal(cost(11,{size:"2K",references:2}),28);
assert.equal(cost(12,{size:"1K",references:1}),221);
for (const [resolution,credits] of [["480p",2080],["720p",1880],["1080p",1680]]) {
  assert.equal(cost(ids.length-1,{resolution,videoInput:false},{completion_tokens:1000000}),credits);
}
console.log("PASS",ids.length,"studio models,",combinations,"quote combinations, reference contracts, order and settlement");
