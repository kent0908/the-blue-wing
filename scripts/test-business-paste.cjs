// Exercise the business paste pipeline without access to the clipboard, storage or paid APIs.
const fs=require("node:fs"),ts=require("typescript"),assert=require("node:assert/strict");
const source=ts.transpileModule(fs.readFileSync("lib/businessPasteImage.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const api={},steps=[];
let w=180,h=90,closed=0,ready=true;
const id="11111111-1111-4111-8111-111111111111";
let registration=false,status="processing";
const asset={id:"asset-registered",type:"image",uploadId:id};
const server=async(path,options)=>{
  if(path.endsWith("/asset-registered")){
    steps.push("refresh");return Response.json({asset:{...asset,status:"active"}});
  }
  assert.equal(path,"/api/business/provider-assets/upload");
  const body=JSON.parse(options.body);steps.push(body.action);
  if(body.action==="initialize"){
    assert.equal(body.contentType,"image/jpeg");
    return Response.json({upload:{id},pathname:"private/test.jpg"});
  }
  if(registration){
    assert.deepEqual(body,{action:"complete",uploadId:id});
    return Response.json({upload:{id,storageReady:true,asset:{...asset,status}}});
  }
  assert.deepEqual(body,{action:"complete",uploadId:id,originalOnly:true});
  return Response.json({upload:{id,storageReady:ready}});
};
const storage={upload:async(path,file,config)=>{
  steps.push("upload");
  assert.equal(path,"private/test.jpg");
  assert.equal(config.access,"private");
  assert.equal(file.type,"image/jpeg");
  assert.deepEqual(JSON.parse(config.clientPayload),{uploadId:id});
}};
const bitmap=async()=>({width:w,height:h,close(){closed++;}});
const canvases=[];
const dom={createElement(name){
  assert.equal(name,"canvas");
  const canvas={width:0,height:0,
    getContext(type,options){
      assert.equal(type,"2d");assert.equal(options.alpha,false);
      return {fillRect(){assert.equal(this.fillStyle,"#fff");canvas.white=true;},
        drawImage(_,x,y,width,height){assert(canvas.white);assert(width<=canvas.width&&height<=canvas.height);}};
    },
    toBlob(fn,type){fn(new Blob(["jpeg"],{type}));}
  };
  canvases.push(canvas);return canvas;
}};
new Function("require","exports","fetch","createImageBitmap","document",source)(()=>storage,api,server,bitmap,dom);
(async()=>{
  const png=new File(["png"],"sample.png",{type:"image/png"});
  const converted=await api.pasteImage(png);
  assert.equal(converted.type,"image/jpeg");assert.equal(converted.name,"sample.jpg");
  assert.deepEqual([canvases[0].width,canvases[0].height],[640,320]);
  for(const [width,height] of [[6400,250],[100,7000],[3840,2160],[720,1280]]){
    w=width;h=height;await api.pasteImage(png);
    const c=canvases.at(-1);
    assert(Math.min(c.width,c.height)>=320&&Math.max(c.width,c.height)<=4096);
    assert(c.width/c.height<=2.5&&c.height/c.width<=2.5);
  }
  assert.equal(closed,5);
  await assert.rejects(api.pasteImage(new File(["svg"],"unsafe.svg",{type:"image/svg+xml"})));
  assert.equal(steps.length,0);
  assert.deepEqual(await api.uploadOriginal(converted),{uploadId:id,name:"sample.jpg",src:"/api/business/provider-assets/uploads/"+id+"/preview"});
  assert.deepEqual(steps,["initialize","upload","complete"]);
  ready=false;await assert.rejects(api.uploadOriginal(converted));
  registration=ready=true;
  const ref=await api.uploadOriginal(converted,undefined,true);
  assert.equal(ref.providerId,asset.id);
  assert.deepEqual(steps.slice(-4),["initialize","upload","complete","refresh"]);
  status="failed";
  await assert.rejects(api.uploadOriginal(converted,undefined,true),/registration/);
  console.log("PASS SIRAYA pending, active and failed registration");
  console.log("PASS paste normalization, opaque background, fit and padding, private upload, failed completion");
})().catch(error=>{console.error(error);process.exitCode=1});
