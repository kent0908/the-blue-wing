const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {assertBusinessCanvasPreflight}=require('../lib/canvas/businessPreflight');
const {businessWorkflowsCopy}=require('../lib/i18n/businessWorkflows');
const {plannerCatalog}=require('../lib/canvas/workflowAgent');
const {storyboard,splitScenes,eligibleStills,frameParameters}=require('../lib/canvas/businessStoryboard');
const {toolsCopy}=require('../lib/i18n/businessTools');
const {buildBusinessModelCatalog}=require('../lib/businessModelCatalog');
const {buildBusinessDedicatedVideoPayload}=require('../lib/businessDedicatedVideo');
const {buildBusinessSeedancePayload}=require('../lib/businessSeedance');
const still="gpt-image-2.6-flare",clip="kling-4.5-preview";
const {models}=buildBusinessModelCatalog({data:[still,clip,"SIRAYA-Seedance-2.6","SIRAYA-Seedance-2.0-mini","SIRAYA-Seedance-2.5","SIRAYA-Seedance-2.0","magi-2","happywan","happywan-prime"].map(id=>({id}))});
const catalog=plannerCatalog(models,models);
const id="11111111-1111-4111-8111-111111111111";
const job={id,kind:'image',status:'completed',images:[{url:'/api/business/media/'+id+'/standard/'+id+'-'+id+'.jpg'}]};
assert(catalog.video.length>=3);
for(const v of catalog.video){
  const model=models.find(m=>m.id===v.id);
  const {graph}=storyboard('Rain','', [{scene:'A train departs',camera:'Track right',seconds:5}],still,v.id,'9:16',catalog);
  assertBusinessCanvasPreflight(graph,graph.nodes.map(n=>n.id),models,businessWorkflowsCopy('zh-Hant'));
  const jobs=[job,{...job,nsfw:true},{...job,status:'failed'},{...job,images:[{url:'https://remote.invalid/file.jpg'}]},{...job,id:'other'}];
  assert.deepEqual(eligibleStills(jobs,model),[job]);
  const adapter=model.seedance?buildBusinessSeedancePayload:buildBusinessDedicatedVideoPayload;
  for(const resolution of model.resolutions){
    const {referenceGenerationIds,referenceOrder,...parameters}=frameParameters(model,id,'  Slow pan  ',5,resolution,false);
    assert.deepEqual(referenceGenerationIds,[id]);assert.deepEqual(referenceOrder,['generated:'+id]);
    if(!model.seedance)delete parameters.referenceOrder;
    const payload=adapter(parameters,[{type:'image',url:'https://owned.invalid/reference-0'}]);
    assert.equal(payload.prompt,'Slow pan'); assert.equal(payload.seconds,5);
    if(model.nativeAudioOnly)assert.equal(payload.generate_audio,true);
  }
  console.log("PASS frame",v.id,model.resolutions.join(','));
}
for(const copy of Object.values(toolsCopy)){
  const scenes=splitScenes(copy.example.join('\r\n  \n'));
  assert.equal(scenes.length,3);
  const shots=scenes.map((scene,i)=>({scene,camera:copy.moves[i],seconds:5+i}));
  const make=(list,look="rain")=>storyboard(copy.exampleName,look,list,still,clip,'9:16',catalog);
  const {graph}=make(shots);
  assert.equal(graph.nodes.length,6);assert.equal(graph.edges.length,3);
  for(let i=0;i<3;i++){
    const [image,video]=graph.nodes.slice(i*2);
    assert.equal(graph.edges[i].fromNode,image.id);assert.equal(graph.edges[i].toNode,video.id);
    assert.equal(video.data.seconds,5+i);assert.equal(video.data.mode,'image-to-video');
    assert.equal(video.data.aspect_ratio,'9:16');assert.equal(video.data.prompt,'rain\n'+scenes[i]+'\n'+copy.moves[i]);
    assert.equal(image.data.prompt,'rain\n'+scenes[i]);
  }
  const {graph:cast}=storyboard(copy.exampleName,"",shots.map((s,i)=>({...s,useCast:i!==1})),still,clip,"16:9",catalog,{name:"Cast",uploadId:id});
  assert.equal(cast.nodes.length,7);
  assert.deepEqual(cast.edges.filter(e=>e.fromNode==='cast').map(e=>e.toNode),["step1","step5"]);
  assertBusinessCanvasPreflight(cast,cast.nodes.map(n=>n.id),models,businessWorkflowsCopy('zh-Hant'));
  assert.equal(make(Array(8).fill(shots[0])).graph.nodes.length,16);
  for(const bad of [[],Array(9).fill(shots[0]),[{...shots[0],scene:' '}],[{...shots[0],seconds:999}]])assert.throws(()=>make(bad));
  assert.throws(()=>make(shots,'https://example.invalid'));
  assert.throws(()=>make(shots,'sk-1234567890123456'));
  assert.throws(()=>storyboard('Demo','',shots,still,'unlisted','1:1',catalog));
}
console.log('PASS four locale scripts, 8-shot limit, model and content validation');
