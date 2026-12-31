import {upload} from "@vercel/blob/client";
import type {BusinessCanvasImageItem} from "./canvas/types";

const endpoint="/api/business/provider-assets/upload";
const mib=1024*1024;
export async function pasteImage(file:File):Promise<File>{
  if(!file.size||file.size>60*mib||!/^image\/(png|jpeg|webp|avif|bmp|x-ms-bmp|jfif)$/i.test(file.type))throw Error("format");
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  try{
    const w=bitmap.width,h=bitmap.height;
    if(!w||!h||w*h>64000000)throw Error("format");
    // Keep the original composition. Pad unusually wide/tall frames without stretching.
    const short=Math.min(w,h),long=Math.max(w,h);
    const scale=Math.min(4096/long,Math.max(1,320/short));
    const width=Math.round(w*scale),height=Math.round(h*scale);
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(width,Math.ceil(height/2.5),320);
    canvas.height=Math.max(height,Math.ceil(width/2.5),320);
    const stem=file.name.replace(/\.[^.]*$/,"").replace(/[\x00-\x1f\x7f/\\]/g,"_").trim().slice(0,88)||"image";
    const name=stem==="image"?"image-"+crypto.randomUUID().slice(0,8):stem;
    if(file.type==="image/jpeg"&&canvas.width===w&&canvas.height===h&&file.size<10*mib)
      return new File([file],name+".jpg",{type:file.type});
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx)throw Error("format");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(bitmap,Math.floor((canvas.width-width)/2),Math.floor((canvas.height-height)/2),width,height);
    const encode=(quality:number)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("format")),"image/jpeg",quality));
    let blob=await encode(.96);
    if(blob.size>=10*mib)blob=await encode(.86);
    if(blob.size>=10*mib||blob.type!=="image/jpeg")throw Error("format");
    return new File([blob],name+".jpg",{type:blob.type});
  }finally{bitmap.close();}
}

export type PastedImage = BusinessCanvasImageItem & {providerId?:string};
export async function uploadOriginal(file:File,signal?:AbortSignal,register=false):Promise<PastedImage>{
  const post=async(body:Record<string,unknown>)=>{
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal});
    if(!response.ok)throw Error("storage");
    return response.json();
  };
  const init=await post({action:"initialize",clientRequestId:crypto.randomUUID(),name:file.name,contentType:file.type,size:file.size});
  const id=init.upload?.id;
  if(!init.pathname||!id)throw Error("storage");
  await upload(init.pathname,file,{access:"private",handleUploadUrl:endpoint,contentType:file.type,clientPayload:JSON.stringify({uploadId:id}),abortSignal:signal});
  const saved=await post({action:"complete",uploadId:id,...(register?{}:{originalOnly:true})});
  if(!saved.upload?.storageReady||saved.upload.id!==id)throw Error("storage");
  const item={uploadId:id,src:"/api/business/provider-assets/uploads/"+encodeURIComponent(id)+"/preview",name:file.name};
  if(!register)return item;
  let asset=saved.upload.asset;
  const providerId=asset?.id;
  if(!providerId||asset.uploadId!==id)throw Error(saved.upload.status==="failed"?"registration":"pending");
  for(let poll=0;poll<40&&asset?.status==="processing";poll++){
    await new Promise(resolve=>setTimeout(resolve,1500));
    signal?.throwIfAborted();
    const response=await fetch("/api/business/provider-assets/"+encodeURIComponent(providerId),{signal,cache:"no-store"});
    if(!response.ok)throw Error("pending");
    asset=(await response.json()).asset;
    if(asset?.id!==providerId)throw Error("registration");
  }
  if(asset?.status==="processing")throw Error("pending");
  if(asset?.status!=="active"||asset.type!=="image")throw Error("registration");
  return {...item,providerId};
}
