const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),ts=require("typescript"),React=require("react"),{renderToStaticMarkup}=require("react-dom/server");
const cache=new Map();let locale="zh-Hant";
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const m={exports:{}};cache.set(file,m);
 const req=id=>{
  if(id==="next/link")return {default:({children,...props})=>React.createElement("a",props,children),__esModule:true};
  if(id==="next/navigation")return {notFound(){throw Error("not found")}};
  if(id==="@/components/ModelLogo")return {default:()=>null,__esModule:true};
  if(id==="@/lib/rateCard")return {listRates:async()=>[]};
  if(id==="@/lib/i18n/server")return {getDict:async()=>({locale,t:load("lib/i18n/dict.ts").DICTS[locale]}),getTr:async()=>load("lib/i18n/tr.ts").trFor(locale)};
  if(id.startsWith(".")||id.startsWith("@/")){
   const root=id.startsWith("@/")?path.resolve(id.slice(2)):path.resolve(path.dirname(file),id);
   return load([root,root+".ts",root+".tsx",path.join(root,"index.ts")].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile())||root);
  }return require(id);
 };
 new Function("require","module","exports",ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(req,m,m.exports);
 return m.exports;
}
function checkPublicModels() {
 const {isNewModel,showcaseBadge,newestFirst}=load("lib/modelNew.ts");
 const legacyFirst=["gpt-image-2.5-sunburst","gpt-image-2","Dola-Seedream-5.5","gemini-nano-banana-3","gpt-image-2.6-flare","gpt-image-2.6-sunburst","gpt-image-2.5-flare"];
 const order=ids=>newestFirst(ids.map(id=>({id}))).map(m=>m.id);
 assert.deepEqual(order(legacyFirst),[legacyFirst[4],legacyFirst[5],legacyFirst[2],legacyFirst[3],legacyFirst[0],legacyFirst[6],legacyFirst[1]]);
 assert.equal(order([...legacyFirst,"gpt-image-2.10-flare"])[0],"gpt-image-2.10-flare");
 assert.deepEqual(order(["kling-4.0","magi-2","SIRAYA-Seedance-2.5","kling-4.5-preview","SIRAYA-Seedance-2.6"]).slice(0,3),["SIRAYA-Seedance-2.6","kling-4.5-preview","magi-2"]);
 for(const file of ["ModelFunctionMenu","Sidebar","canvas/CanvasEditor","business/BusinessStudioNav","business/BusinessWorkspace","business/BusinessModelCatalog","business/BusinessWorkflowEditor"]){
   assert.match(fs.readFileSync("components/"+file+".tsx","utf8"),/newestFirst\(/,file);
 }
 const {publicCatalog}=load("lib/publicPicker.ts");
 const {modalityOf}=load("lib/pricing.ts");
 const {MODEL_PAGES}=load("lib/seo/models.ts");
 const ids=["gpt-image-2.5-sunburst","gpt-image-2.5-flare","gpt-image-2.6-sunburst","gpt-image-2.6-flare",
   "SIRAYA-Seedance-2.5","SIRAYA-Seedance-2.6","kling-4.0","kling-4.5-preview","magi-2","happywan","happywan-prime"];
 const catalog=ids.map(id=>({id,modality:modalityOf(id)}));
 assert.equal(modalityOf("magi-2"),"video");
 for(const {id} of catalog) {
   const fresh=/^(?:gpt-image-2\.6-|SIRAYA-Seedance-2\.6$|kling-4\.5-preview$|magi-2$)/.test(id);
   assert.equal(isNewModel(id,catalog),fresh,id);
   for(const badge of ["新","NEW","new",null]) assert.equal(showcaseBadge(badge,id,catalog),fresh?"新":null,id);
   assert.equal(showcaseBadge("熱門",id,catalog),"熱門");
 }
 assert.equal(isNewModel("gpt-image-2.6-flare",[{id:"gpt-image-2.10-sunburst"}]),false);
 assert.equal(isNewModel("kling-4.5-preview",[{id:"kling-5.0"}]),false);
 assert.equal(isNewModel("NSFW-Seedance-2.5"),false);
 const rates=catalog.map(m=>({modelId:m.id,modality:m.modality}));
 const available=publicCatalog(catalog,rates.filter(r=>!r.modelId.includes("image-2.6")));
 assert.deepEqual(available.filter(m=>!m.available).map(m=>m.id),ids.slice(2,4));
 assert.deepEqual(available.filter(m=>m.available).map(m=>m.id),ids.filter(id=>!id.includes("image-2.6")));
 for (const id of ["SIRAYA-Seedance-2.6","kling-4.5-preview","magi-2","gpt-image-2.6-flare","gpt-image-2.6-sunburst"]) {
   assert.equal(load("lib/retailMeter.ts").tariffFor(id)?.modality, modalityOf(id), id);
 }
 const businessPages=MODEL_PAGES.filter(m=>m.workspace);
 // A BYOK guide may describe a model also sold for credits. Its URL still
 // opens BYOK, while the model ID may be usable directly in /studio.
 const {tariffFor}=load("lib/retailMeter.ts");
 for(const entry of businessPages) {
   if(tariffFor(entry.id)) continue;
   assert.equal(publicCatalog([{id:entry.id,modality:entry.kind}],rates).length,0,entry.slug);
 }
 for(const file of ["app/page.tsx","app/landing/page.tsx","components/FilmSeason.tsx","components/HeroCarousel.tsx","components/IndustryCreativeHub.tsx","components/SeedanceDraftShowcase.tsx"]){
   const src=fs.readFileSync(file,"utf8");
   assert.doesNotMatch(src,/\/business(?:[/?'"`#]|$)/,file);
   for(const m of businessPages) assert.ok(!src.includes("/models/"+m.slug),file+" -> "+m.slug);
 }
 for(const file of ["components/ModelFunctionMenu.tsx","components/Sidebar.tsx","components/canvas/CanvasEditor.tsx"]){
   const src=fs.readFileSync(file,"utf8");
   assert.match(src,/isNewModel\([\w.]+,\s*\w+\)/,file);
 }
 const home=fs.readFileSync("app/page.tsx","utf8");
 assert.match(home,/showcaseBadge\(/);
 assert.match(home,/showcase\.filter\(usable\)/);
 for(const [,mode,id] of home.matchAll(/targetMode: "(\w+)", modelId: "([^"]+)"/g)){
   assert.equal(modalityOf(id),mode,id);
   assert.equal(publicCatalog([{id,modality:mode}],[]).length,1,id);
 }
 console.log("PASS public homepage routes, business isolation, picker availability and badge rollover");
}
(async()=>{
 checkPublicModels();
 require("node:child_process").execFileSync(process.execPath,["scripts/test-studio-releases.cjs"],{stdio:"inherit"});
 const catalog=load("lib/seo/models.ts"),biz=load("lib/businessModelCatalog.ts"),page=load("app/models/[slug]/page.tsx"),translations=load("lib/i18n/strings/parts/modelRelease.ts");
 const newPages=catalog.MODEL_PAGES.filter(p=>p.workspace==="business");
 assert.equal(new Set(catalog.MODEL_PAGES.map(p=>p.slug)).size,catalog.MODEL_PAGES.length);
 for(const p of newPages){
  if(p.id.startsWith("happywan")) assert.equal(load("lib/modelBadge.ts").modelBadgeFor(p.id).letter,"HW");
  assert.ok(biz.buildBusinessModelCatalog({data:[{id:p.id}]}).models.some(m=>m.id===p.id));
  assert.equal(catalog.modelPricing(p,[{modelId:p.id,active:true,credits:999}]),null);
  for(const key of [p.tagline,p.blurb,...p.bestFor,...p.notFor,...(p.faqs??[]).flatMap(f=>[f.question,f.answer])]){
   assert.ok(translations.MODEL_RELEASE_EN[key],"English: "+key);
   assert.ok(translations.MODEL_RELEASE_JA[key],"Japanese: "+key);
  }
 }
 assert.deepEqual(catalog.modelSpecs(newPages.find(p=>p.id==="kling-4.0-flash")).resolutions,["720p"]);
 assert.equal(catalog.modelSpecs(newPages.find(p=>p.id==="z-image-spicy")).refImages,false);
 assert.equal(catalog.modelSpecs(newPages.find(p=>p.id==="Dola-Seedream-5.5")).maxRefs,10);
 const locales=["zh-Hant","zh-Hans","en","ja"];
 for(locale of locales)for(const p of newPages){
  const params=Promise.resolve({slug:p.slug});
  const html=renderToStaticMarkup(await page.default({params}));
  const data=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  assert.ok(data.find(d=>d["@type"]==="SoftwareApplication").inLanguage===locale);
  assert.ok(!data.find(d=>d["@type"]==="SoftwareApplication").offers);
  const faq=data.find(d=>d["@type"]==="FAQPage");
  for(const f of faq.mainEntity)assert.ok(html.includes(escape(f.name))&&html.includes(escape(f.acceptedAnswer.text)),"Schema must match visible FAQ");
  assert.ok(html.includes("/business?kind="+p.kind+"&amp;model="+encodeURIComponent(p.id)));
  assert.ok(html.includes(p.sourceUrl));
  const meta=await page.generateMetadata({params});
  assert.equal(meta.alternates.canonical,"/models/"+p.slug);
  assert.ok(!meta.title.includes("點數"));
 }
 const sand = catalog.modelPageBySlug("magi-2-batch");
 assert.equal(catalog.modelPricing(sand,[]),null);
 for(locale of ["zh-Hant","zh-Hans","en","ja"]){
  const html=renderToStaticMarkup(await page.default({params:Promise.resolve({slug:sand.slug})}));
  assert.ok(html.includes("/business?kind=video&amp;tab=sand") && html.includes(sand.sourceUrl));
  const schema=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  assert.ok(schema.some(obj=>obj["@type"]==="FAQPage" && obj.mainEntity.length));
 }
 // Every current release has a public guide and every guide's specs use the executable adapter.
 for(const id of ["kling-4.0","kling-4.0-flash","Dola-Seedream-5.5","SIRAYA-Seedance-2.5-flash","z-image-spicy","z-image-spicy-pro"])assert.ok(newPages.some(p=>p.id===id));
 for(const id of ["happywan-spicy","happywan-prime-spicy"]){
   const p=catalog.modelPageBySlug(id);
   assert.equal(p.id,id);
   assert.equal(p.workspace,"business");
   assert.equal(catalog.modelSpecs(p).maxSeconds,45);
 }
 console.log("PASS model release coverage, "+newPages.length*locales.length+" localized page renders, metadata, grants, business pricing and visible FAQ/schema parity");
})().catch(e=>{console.error(e);process.exitCode=1});
function escape(s){return s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#x27;");}
