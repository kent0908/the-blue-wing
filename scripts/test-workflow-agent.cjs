const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {compilePlan,plannerCatalog,planRequest,checkBrief}=require('../lib/canvas/workflowAgent');
const {buildBusinessModelCatalog}=require('../lib/businessModelCatalog');
const {getGenerationModes}=require('../lib/generationModes');
const {validateGeneration}=require('../lib/generationValidation');
const {PLAN_TOKENS}=require('../lib/canvas/workflowAgent');
const {agentCopy}=require('../lib/i18n/workflowAgent');

const still='ByteDance-Seedream-4.5';
const clip='SIRAYA-Seedance-2.6';
const older='SIRAYA-Seedance-2.0-mini';
const planner='gpt-4.1-mini';
const {models}=buildBusinessModelCatalog({data:[planner,still,clip,older,'magi-2','kling-4.5-preview'].map(id=>({id}))});
const restricted=plannerCatalog([{id:planner,modality:'video'}, {id:still,modality:'image',available:false}, {id:clip,modality:'video',nsfw:true}]);
assert.deepEqual(restricted,{text:[],video:[],image:[]});
assert(!checkBrief('sk-'+'X'.repeat(25)));
for(const business of [false,true]){
  const catalog=plannerCatalog(models,business?models:undefined);
  assert.deepEqual(catalog.text,[planner]);
  assert.equal(catalog.video.length,4);
  const build=steps=>compilePlan(JSON.stringify({name:'Test',steps}),catalog,business);
  const key={kind:'image',model:still,prompt:'morning, 16:9',ratio:'9:16',assetIds:[15],output:{url:'x'}};
  const shot={kind:'video',model:clip,prompt:'pan',from:1,seconds:6};
  const {graph,steps}=build([key,shot,{...shot,prompt:'static'}]);
  assert.equal(graph.nodes[0].data.prompt,'morning');
  const [w,h]=graph.nodes[0].data.size.split('x').map(Number);
  assert(Math.abs(w/h-9/16)<.01);
  assert(!graph.nodes[0].output && !graph.nodes[0].data.assetIds);
  assert.deepEqual(graph.edges.map(e=>[e.fromNode,e.toNode,e.toPort]),[['step1','step2','image'],['step1','step3','image']]);
  for(const n of graph.nodes.slice(1)){
    assert.equal(n.data.mode,'image-to-video');
    assert.equal(n.data.aspect_ratio,'9:16');
    assert.equal(n.data.seconds,6);
  }
  assert.deepEqual(build(steps).graph,graph);
  for(const {id} of catalog.video){
    const [upload,video]=build([{kind:'source',businessItems:['bad']},{...shot,model:id}]).graph.nodes;
    assert.deepEqual(upload.data,business?{items:[],businessItems:[]}:{items:[]});
    if(!business) assert(getGenerationModes(id,"video").some(m=>m.enabled&&m.id===video.data.mode));
  }
  for(const invalid of [[],[shot],[{kind:'source'}],[key,{...shot,seconds:999}],[{kind:'script'}],
    [key,{...shot,model:'unknown'}],[key,shot,{...shot,from:2}],[key,{...shot,from:2}],
    [{...key,prompt:'asset://asset-abc'}],[{...key,prompt:'https://example.org/a'}],Array(17).fill(key)]){
    assert.throws(()=>build(invalid));
  }
  for(const [locale,t] of Object.entries(agentCopy)){
    const req=planRequest(locale,catalog,t.briefs[0],JSON.stringify({name:'Test',steps}));
    assert.deepEqual(JSON.parse(req.input).previous.steps,steps);
    assert.equal(req.messages[0].role,'system');
    assert(req.instruction.includes(clip));
    assert(req.input.length+req.instruction.length<12000);
    validateGeneration({model:planner,max_tokens:PLAN_TOKENS,messages:business?[{role:'user',content:req.instruction+'\n'+req.input}]:req.messages,...(business?{}:{stream:false})},'text',business?'business':'public');
  }
}
// Exercise the actual handler with a changed quote. No billing or network access.
const {NextRequest,NextResponse}=require('next/server');
const mocks={
  'next/server':{NextResponse},
  '@/lib/apiauth':{requireUser:async()=>({user:{id:1}})},
  '@/lib/credits':{creditCost:async()=>3},
  '@/lib/retailMeter':require('../lib/retailMeter'),
  '@/lib/generationValidation':{validateGeneration},
  '@/lib/errors':{errorResponse:e=>{throw e;}}
};
const route={exports:{}};
const code=ts.transpileModule(fs.readFileSync(require.resolve('../app/api/chat/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function('require','module','exports',code)(id=>mocks[id]??{},route,route.exports);
const request=new NextRequest('https://example.invalid/api/chat',{method:'POST',headers:{'x-blue-wing-expected-credits':'2'},body:JSON.stringify({
  model:planner,messages:planRequest('en',plannerCatalog(models),'Make a coffee ad').messages,max_tokens:PLAN_TOKENS,stream:false
})});
route.exports.POST(request).then(async response=>{
  assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,'stale_quote');
  console.log('Workflow agent validation, catalog, graph, revisions, workspace isolation and price protection passed');
}).catch(error=>{console.error(error);process.exitCode=1;});
