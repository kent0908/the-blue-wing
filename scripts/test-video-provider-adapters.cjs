// Actual siraya.createVideo -> model adapter -> isolated HTTP request. Fetch is mocked; zero paid calls.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const cache=new Map();let monitoring=0;
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>id==='./modelMonitoring'?{monitoredModelFetch:async(url,init)=>{monitoring++;return fetch(url,init)}}:id.startsWith('.')?load(path.resolve(path.dirname(file),id)+'.ts'):require(id),mod,mod.exports);return mod.exports;}
const api=load('lib/siraya.ts'),kling=load('lib/klingVideo.ts'),minimax=load('lib/minimaxVideo.ts');
const originalFetch=global.fetch, savedPrimary=process.env.SIRAYA_API_KEY,savedBackup=process.env.SIRAYA_API_KEY_2;
process.env.SIRAYA_API_KEY='platform-fixture-primary';process.env.SIRAYA_API_KEY_2='platform-fixture-backup';
let calls=0,wire,lastKey,lastUrl,count=0;
global.fetch=async(url,init)=>{calls++;wire=JSON.parse(init.body);lastKey=init.headers.get('Authorization');lastUrl=url;return Response.json({id:'video_fixture_owned',status:'processing'})};
async function check(name,fn){calls=monitoring=0;wire=null;await fn();count++;console.log('PASS '+name)}
(async()=>{
 const {studioVideoPayload}=load('lib/studioVideo.ts');
 for (const model of ['SIRAYA-Seedance-2.6-flash','SIRAYA-Seedance-2.6','kling-4.5-preview','magi-2','happywan-prime','gemini-omni-1.1-flash-preview']) {
   await check(model+' retail frames reach the monitored endpoint unchanged',async()=>{
     const body={model,prompt:'A paper city',seconds:6,resolution:'1080p',generate_audio:true};
     const frames=['a','b'].map(id=>({type:'image',url:'https://example.org/'+id+'.png'}));
     const payload=studioVideoPayload(body,'first-last-frame',frames);
     await api.createStudioVideo(payload);
     assert.equal(calls,1);assert.equal(monitoring,1);assert.equal(lastKey,'Bearer platform-fixture-primary');
     assert.equal(new URL(lastUrl).pathname,'/v1/videos/generations');assert.deepEqual(wire,payload);
     assert.equal(wire.frame_images[1].image_url,frames[1].url);
     assert.equal(wire.model,model);assert.equal(wire.seconds,6);
   });
 }
 for (const model of ['kling-image-4.0','kling-image-4.0-long']) {
   await check(model+' image wire excludes unsupported settings',async()=>{
     await api.createImage({model,prompt:'A paper city',n:1,size:'2K',response_format:'url',image:'https://example.org/a.png'});
     assert.equal(calls,1);assert.equal(monitoring,1);assert.equal(wire.size,undefined);
     assert.equal(wire.response_format,undefined);assert.equal(wire.resolution,'2k');
     assert.equal(wire.skill,model.endsWith('long')?'webpage':undefined);
     assert.equal(new URL(lastUrl).pathname,'/v1/images/generations');
   });
 }
 for(const caps of kling.KLING_VIDEO_MODELS)await check(caps.id+' actual BYOK createVideo uses exact native wire contract',async()=>{const resolution=caps.id==='kling-2.6'?'1080p':caps.resolutions[0];await api.createVideo({model:caps.id,prompt:'A paper city',seconds:10,resolution,generate_audio:caps.supportsAudio,async:true},{apiKey:'sk-fixture-business-owner'});assert.equal(calls,1);assert.equal(monitoring,0);assert.equal(lastKey,'Bearer sk-fixture-business-owner');assert.equal(new URL(lastUrl).origin,'https://llm.siraya.ai');assert.equal(wire.duration,10);assert.equal(wire.seconds,undefined);assert.equal(wire.generate_audio,undefined);assert.equal(wire.resolution,resolution);assert.equal(wire.audio,caps.id==='kling-2.5-turbo'?undefined:caps.supportsAudio?'native':'off');});
 for(const caps of minimax.MINIMAX_VIDEO_MODELS)await check(caps.id+' actual BYOK createVideo sends uppercase tiers and native audio without fake toggle',async()=>{await api.createVideo({model:caps.id,prompt:'A paper city',seconds:7,resolution:caps.resolutions.at(-1),generate_audio:true,async:true},{apiKey:'sk-fixture-business-owner'});assert.equal(calls,1);assert.equal(monitoring,0);assert.equal(lastKey,'Bearer sk-fixture-business-owner');assert.equal(wire.seconds,7);assert.equal(wire.resolution,caps.resolutions.at(-1).toUpperCase());assert.equal(wire.generate_audio,undefined);assert.equal(wire.audio,undefined);assert.equal(wire.aspect_ratio,'16:9');assert.equal(wire.duration,undefined);});
 await check('consumer MiniMax path uses same adapter and existing platform monitoring',async()=>{await api.createVideo({model:'minimax-h3',prompt:'A paper city',seconds:4,resolution:'2k',generate_audio:true});assert.equal(calls,1);assert.equal(monitoring,1);assert.equal(lastKey,'Bearer platform-fixture-primary');assert.equal(wire.resolution,'2K');assert.equal(wire.generate_audio,undefined);});
 await check('invalid unquoted material/audio combinations fail before any HTTP request',async()=>{for(const body of [{model:'minimax-h3',prompt:'A city',resolution:'768p',generate_audio:false},{model:'minimax-h3-max',prompt:'A city',seconds:4,resolution:'480p'},{model:'minimax-h3',prompt:'A city',resolution:'768p',input_references:[{type:'video',url:'source'}]},{model:'kling-2.6',prompt:'A city',seconds:5,resolution:'720p',generate_audio:true}])await assert.rejects(()=>api.createVideo(body,{apiKey:'sk-fixture-business-owner'}));assert.equal(calls,0);assert.equal(monitoring,0);});
 console.log(`Video provider adapters: ${count} actual client/HTTP contract cases passed; zero paid calls.`);
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{global.fetch=originalFetch;if(savedPrimary===undefined)delete process.env.SIRAYA_API_KEY;else process.env.SIRAYA_API_KEY=savedPrimary;if(savedBackup===undefined)delete process.env.SIRAYA_API_KEY_2;else process.env.SIRAYA_API_KEY_2=savedBackup});
