/* Execute gallery rendering and draft mutations. No network, credentials or paid calls. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true};
function load(file,mocks={}){const loaded={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions}).outputText;new Function('require','module','exports',code)(name=>{if(Object.hasOwn(mocks,name))return mocks[name];if(name==='./simplifyChinese'||name==='../i18n/simplifyChinese')return require('./fixtures/load-simplify-chinese.cjs');throw Error('Unhandled gallery fixture import '+name);},loaded,loaded.exports);return loaded.exports;}
const {businessWorkflowsCopy,workflowText}=load('lib/i18n/businessWorkflows.ts');
const {shortDramaTemplate}=load('lib/canvas/shortDramaTemplate.ts');
const jsx=(type,props)=>({type,props:props??{}}),runtime={jsx,jsxs:jsx,Fragment:Symbol('Fragment')};
let locale='en',stateIndex=0,stateOverrides=[],idIndex=0;
const {default:BusinessWorkflows,businessStarterGraph}=load('components/business/BusinessWorkflows.tsx',{
  'react/jsx-runtime':runtime,react:{useId:()=>`gallery-id-${++idIndex}`,useCallback:fn=>fn,useEffect:()=>{},useRef:value=>({current:value}),useState:initial=>{const index=stateIndex++,value=Object.hasOwn(stateOverrides,index)?stateOverrides[index]:initial;return[value,()=>{}];}},
  'next/link':function FixtureLink(){},'next/navigation':{useRouter:()=>({push(){throw Error('Rendering cannot navigate');}})},
  '@/components/Icons':{IconCanvas:function FixtureCanvas(){},IconPlus:function FixturePlus(){}},
  '@/lib/i18n/client':{useLocale:()=>locale},'@/lib/i18n/businessWorkflows':{businessWorkflowsCopy,workflowText},
  '@/components/canvas/WorkflowAgent':()=>null,
  '@/lib/canvas/shortDramaTemplate':{shortDramaTemplate},
  './BusinessWorkflows.module.css':new Proxy({},{get:(_target,key)=>String(key)}),
});
const flatten=value=>value==null||typeof value==='boolean'?[]:Array.isArray(value)?value.flatMap(flatten):typeof value==='object'?[value,...flatten(value.props?.children)]:[value];
function render(overrides={},models=[]){stateIndex=idIndex=0;stateOverrides=overrides;return BusinessWorkflows({models});}
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const version='a'.repeat(32), nextVersion='b'.repeat(32);
const updatedAt='2026-10-20T08:00:00.000Z';
const row=(overrides={})=>({id:uid,name:'Blue feather',nodeCount:3,updatedAt,version,...overrides});
const apiWorkflow=(overrides={})=>({id:uid,name:'My own draft',graph:{nodes:[],edges:[]},updatedAt,version:nextVersion,...overrides});
const models=[{id:'adult-image',modality:'image',nsfw:true,supportsReferences:true},{id:'own-image',modality:'image',nsfw:false,supportsReferences:true,sizes:['2048x2048']},{id:'unconnected-kling',modality:'video',nsfw:false,supportsReferences:true},{id:'own-video',modality:'video',nsfw:false,supportsReferences:true,seedance:{version:'2.5'},resolutions:['1080p'],defaultSeconds:6,aspectRatios:['16:9']}];
const source=fs.readFileSync(path.join(root,'components/business/BusinessWorkflows.tsx'),'utf8');
const ast=ts.createSourceFile('BusinessWorkflows.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const declarations={};
function visit(node){if(ts.isVariableDeclaration(node)&&node.initializer){const name=node.name.getText(ast);if(['saveDraft','validSummary','UUID','VERSION'].includes(name))declarations[name]=node.initializer.getText(ast);}ts.forEachChild(node,visit);}visit(ast);assert.equal(Object.keys(declarations).length,4);
function context(overrides={}){
  const calls=[],pushes=[];
  const state={
    saveLock:{current:false},saving:false,error:'',name:'My own draft',starter:'blank',models:[],t:businessWorkflowsCopy('en'),locale:'en',query:'',businessStarterGraph,
    renameStale:false,draftDialog:{kind:'create'},rows:[row()],notice:'',reloads:0,nameRef:{current:{focus(){}}},
    setSaving:value=>{state.saving=value;},setFormError:value=>{state.error=value;},setRenameStale:value=>{state.renameStale=value;},
    setWorkflows:update=>{state.rows=update(state.rows);},setQuery:value=>{state.query=value;},setNotice:value=>{state.notice=value;},
    closeDialog:()=>{state.draftDialog=null;},loadWorkflows:async()=>{state.reloads++;},router:{push:href=>pushes.push(href)},
    fetch:async(url,init)=>{assert.ok(['/api/business/workflows',`/api/business/workflows/${uid}`].includes(url),'No consumer or paid generation API');calls.push({url,init});return{ok:true,json:async()=>({workflow:apiWorkflow()})};},
    ...overrides,
  };
  const code=`const UUID=${declarations.UUID}, VERSION=${declarations.VERSION}, validSummary=${declarations.validSummary};globalThis.saveDraft=${declarations.saveDraft};`;
  vm.runInNewContext(ts.transpileModule(code,{compilerOptions}).outputText,state);
  return{state,calls,pushes};
}
const submit={preventDefault(){}};
let passed=0;async function test(name,run){await run();passed++;console.log('PASS business workflow UI: '+name);}
(async()=>{
await test('all starter graphs stay business-only and can be drafted without a key or models',()=>{for(const starter of['blank','imageVideo','sourceTemplate','shortDrama']){const graph=businessStarterGraph(starter,[]);assert.ok(Array.isArray(graph.nodes)&&Array.isArray(graph.edges));assert.ok(!JSON.stringify(graph).includes('assetId'));const nodeIds=new Set(graph.nodes.map(node=>node.id));for(const edge of graph.edges){assert.ok(nodeIds.has(edge.fromNode)&&nodeIds.has(edge.toNode));}for(const node of graph.nodes)if(node.type==='loadImage'){assert.deepEqual(node.data.items,[]);assert.deepEqual(node.data.businessItems,[]);}}assert.deepEqual(businessStarterGraph('blank',[]),{nodes:[],edges:[]});assert.equal(businessStarterGraph('imageVideo',[]).nodes.length,3);});
await test('starters select only regular models actually available in the business catalogue',()=>{const graph=businessStarterGraph('imageVideo',models);assert.equal(graph.nodes.find(node=>node.type==='image').data.model,'own-image');assert.equal(graph.nodes.find(node=>node.type==='image').data.size,'2048x2048');assert.equal(graph.nodes.find(node=>node.type==='video').data.model,'own-video');assert.equal(graph.nodes.find(node=>node.type==='video').data.seconds,6);assert.equal(graph.nodes.find(node=>node.type==='video').data.resolution,'1080p');});
await test('generated-image chains choose verified Seedance or dedicated i2v/r2v adapters and never guess a generic video route',()=>{const generic={id:'kling-generic',modality:'video',nsfw:false,supportsReferences:true};const textOnly={id:'wan-t2v',modality:'video',nsfw:false,supportsReferences:true,dedicatedVideo:{capability:'text-to-video'}};assert.equal(businessStarterGraph('imageVideo',[generic,textOnly]).nodes.find(node=>node.type==='video').data.model,'');for(const capability of['image-to-video','subject-reference']){const dedicated={id:'own-dedicated',modality:'video',nsfw:false,supportsReferences:true,dedicatedVideo:{capability}};assert.equal(businessStarterGraph('imageVideo',[generic,textOnly,dedicated]).nodes.find(node=>node.type==='video').data.model,'own-dedicated');assert.equal(businessStarterGraph('imageVideo',[generic,dedicated,...models]).nodes.find(node=>node.type==='video').data.model,'own-video');}});
await test('create submits a draft only, uses localized default names and navigates inside business',async()=>{for(const language of['zh-Hant','zh-Hans','en','ja']){const {state,calls,pushes}=context({name:' ',starter:'sourceTemplate',t:businessWorkflowsCopy(language)});await state.saveDraft(submit);assert.equal(calls.length,1);assert.equal(calls[0].init.method,'POST');const body=JSON.parse(calls[0].init.body);assert.equal(body.name,businessWorkflowsCopy(language).untitled);assert.equal(body.graph.nodes[0].type,'loadImage');assert.deepEqual(pushes,[`/business/workflows/${uid}`]);assert.equal(state.saving,false);assert.equal(state.saveLock.current,false);}});
await test('the short film creates only a localized business draft with four first-frame video branches',async()=>{
  const image={id:'owned-film-image',modality:'image',nsfw:false,supportsReferences:true,maxReferenceImages:1,sizes:['1024x1024','1312x736']};
  const video={id:'owned-film-video',modality:'video',nsfw:false,supportsReferences:true,seedance:{modes:['freestyle','image-to-video']},resolutions:['1080p','720p'],minSeconds:4,maxSeconds:10,aspectRatios:['16:9']};
  const wrongVideo={...video,id:'wrong-duration',secondsOptions:[5,8]};
  for(const language of ['zh-Hant','zh-Hans','en','ja']){
    const {state,calls,pushes}=context({name:' ',starter:'shortDrama',locale:language,t:businessWorkflowsCopy(language),models:[{...image,id:'restricted-image',nsfw:true},wrongVideo,image,video]});
    await state.saveDraft(submit);
    assert.equal(calls.length,1);
    assert.equal(calls[0].url,'/api/business/workflows');
    const body=JSON.parse(calls[0].init.body);
    assert.equal(body.name,businessWorkflowsCopy(language).shortDrama);
    assert.deepEqual(pushes,[`/business/workflows/${uid}`]);
    const draft=body.graph,shots=draft.nodes.filter(node=>node.type==='video');
    assert.deepEqual(draft.edges,shortDramaTemplate(language).graph.edges);
    assert.equal(shots.length,4);
    for(const node of draft.nodes.filter(node=>node.type==='image')){
      assert.equal(node.data.model,image.id);
      assert.equal(node.data.size,'1312x736');
    }
    for(const shot of shots){
      assert.equal(shot.data.model,video.id);
      assert.equal(shot.data.mode,'image-to-video');
      assert.equal(shot.data.seconds,6);
      assert.equal(shot.data.resolution,'720p');
      assert.equal(shot.data.generate_audio,false);
    }
    const unmatched=businessStarterGraph('shortDrama',[{...image,sizes:['1024x1024']},wrongVideo],language);
    assert.ok(unmatched.nodes.filter(node=>node.type==='video'||node.type==='image').every(node=>node.data.model===''));
    assert.ok(draft.nodes.every(node=>!node.output&&node.type!=='loadImage'));
  }
});
await test('rapid duplicate create clicks produce one request and no paid job',async()=>{let release;const {state,calls,pushes}=context();state.fetch=(url,init)=>{assert.equal(url,'/api/business/workflows');calls.push({url,init});return new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>({workflow:apiWorkflow()})});});};const first=state.saveDraft(submit);await state.saveDraft(submit);assert.equal(calls.length,1);release();await first;assert.deepEqual(pushes,[`/business/workflows/${uid}`]);});
await test('refused and malformed create responses cannot navigate to consumer or external URLs',async()=>{for(const response of[{ok:false,json:async()=>({error:{message:'Draft quota reached'}})},{ok:true,json:async()=>({workflow:apiWorkflow({id:'https://evil.invalid'})})},{ok:true,json:async()=>({})}]){const {state,pushes}=context({fetch:async()=>response});await state.saveDraft(submit);assert.equal(pushes.length,0);assert.ok(state.error);assert.equal(state.saveLock.current,false);assert.equal(state.draftDialog.kind,'create');}});
await test('rename updates only the name with the row version, then shows the saved result even when it no longer matches the filter',async()=>{const {state,calls,pushes}=context({draftDialog:{kind:'rename',workflow:row()},query:'feather'});await state.saveDraft(submit);assert.deepEqual(calls.map(({url,init})=>[url,init.method,JSON.parse(init.body)]),[[`/api/business/workflows/${uid}`,'PATCH',{name:'My own draft',version}]]);assert.equal(state.rows[0].name,'My own draft');assert.equal(state.rows[0].nodeCount,3);assert.equal(state.rows[0].version,nextVersion);assert.equal(state.query,'');assert.equal(state.notice,state.t.renamed);assert.equal(state.draftDialog,null);assert.equal(state.reloads,1);assert.deepEqual(pushes,[]);});
await test('rename conflict preserves the original row and stops a stale retry',async()=>{const {state}=context({draftDialog:{kind:'rename',workflow:row()}});let attempts=0;state.fetch=async()=>{attempts++;return{ok:false,status:409,json:async()=>({})};};await state.saveDraft(submit);assert.equal(state.reloads,1);assert.equal(state.renameStale,true);assert.equal(state.error,state.t.renameConflict);assert.equal(state.rows[0].version,version);assert.equal(state.name,'My own draft');await state.saveDraft(submit);assert.equal(attempts,1);});
await test('blank and unchanged rename values make no network call',async()=>{for(const name of['  ',row().name]){const {state,calls}=context({draftDialog:{kind:'rename',workflow:row()},name});await state.saveDraft(submit);assert.equal(calls.length,0);if(name.trim())assert.equal(state.draftDialog,null);else assert.equal(state.error,state.t.nameRequired);}});
await test('four-language library exposes the guide, copy, open, rename and four starting layouts',()=>{for(const language of['zh-Hant','zh-Hans','en','ja']){locale=language;const copy=businessWorkflowsCopy(locale),tree=flatten(render({0:[row({name:'海の記憶'})],1:false}));assert.ok(tree.includes(copy.title));assert.ok(tree.includes(copy.copyDrama));assert.ok(!tree.some(node=>node.type==='form'));const links=tree.filter(node=>typeof node.props?.href==='string');assert.ok(links.some(node=>node.props.href===`/business/workflows/${uid}`&&node.props['aria-label'].startsWith(copy.open)));assert.ok(links.some(node=>node.props.href==='/canvas/guide'));assert.ok(tree.some(node=>node.type==='button'&&node.props['aria-label']===`${copy.rename}: 海の記憶`));const dialog=flatten(render({0:[row()],1:false,7:'shortDrama',8:{kind:'create'}}));assert.ok(dialog.some(node=>node.type==='form'&&typeof node.props.onSubmit==='function'));assert.equal(dialog.filter(node=>node.props?.type==='radio').length,4);assert.ok(dialog.some(node=>node.props?.value==='shortDrama'&&node.props?.checked));assert.ok(dialog.includes(copy.dramaModels));assert.ok(dialog.includes(copy.createAndOpen));}});
await test('search changes the real rendered own-workflow collection and its count without touching source data',()=>{locale='en';const own=[row(),row({id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',name:'Paper theatre',nodeCount:2})];const tree=flatten(render({0:own,1:false,6:'BLUE'}));const links=tree.filter(node=>node.props?.href?.startsWith('/business/workflows/'));assert.equal(links.length,1);assert.equal(links[0].props.href,`/business/workflows/${uid}`);assert.ok(tree.includes('1 of 2 workflows'));assert.equal(own.length,2);});
await test('loading, failed load, empty list and empty search are distinct',()=>{locale='en';const t=businessWorkflowsCopy(locale);const messages=[[{},t.loading],[{1:false,3:true},t.error],[{0:[],1:false},t.empty],[{0:[row()],1:false,6:'unknown title'},t.noMatches]];for(const [overrides,expected] of messages){const tree=flatten(render(overrides));assert.ok(tree.includes(expected));for(const [,other] of messages)if(other!==expected)assert.ok(!tree.includes(other));}});
await test('direct workflow index redirects to the approved business tab and does not create drafts',()=>{const redirect=load('app/business/workflows/page.tsx',{'next/navigation':{redirect:href=>{assert.equal(href,'/business?tab=workflows');throw Error('fixture-redirect');}}}).default;assert.throws(()=>redirect(),/fixture-redirect/);});
console.log(`Business workflow gallery: ${passed} passed; no network, key writes, DB writes or paid calls.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
