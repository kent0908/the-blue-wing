"use client";

import {useState} from "react";
import Image from "next/image";
import {useLocale} from "@/lib/i18n/client";
import {appCopy} from "@/lib/i18n/businessApps";
import {toolsCopy} from "@/lib/i18n/businessTools";
import {productionCopy} from "@/lib/i18n/businessProduction";
import {businessCopy} from "@/lib/i18n/business";
import {checkBrief} from "@/lib/canvas/workflowAgent";
import {buildBusinessSeedancePayload} from "@/lib/businessSeedance";
import {buildBusinessDedicatedVideoPayload} from "@/lib/businessDedicatedVideo";
import {buildBusinessZImagePayload} from "@/lib/businessZImage";
import type {CastPortrait} from "@/lib/canvas/businessStoryboard";
import type {BusinessModel,BusinessKind,BusinessSubmission} from "./types";
import BusinessAssets, {type BusinessAssetDeletion} from "./BusinessAssets";
import BusinessPricePreview from "./BusinessPricePreview";
import css from "./BusinessCreativeTools.module.css";
import ui from "./BusinessApps.module.css";

export type AppEntry={id:string;kind:BusinessKind;index:number;name:string;instruction:string;cover:string;output:string;input:string;slots:number};
export type AppContext={
  models:BusinessModel[]; current?:string; blocked:boolean; prompt:string;
  review:(r:BusinessSubmission)=>void; onDeleted:(d:BusinessAssetDeletion)=>void;
};
type Props=AppContext & {
  app:AppEntry; portraits?:CastPortrait[]; initial?:CastPortrait;
  back:()=>void; busy:boolean; onBusy:(value:boolean)=>void;
};
const settled=()=>{};
export const preview=(id:string)=>"/api/business/provider-assets/uploads/"+encodeURIComponent(id)+"/preview";

export default function BusinessAppForm(props:Props){
  const locale=useLocale(),a=appCopy[locale],t=toolsCopy[locale],h=productionCopy[locale],b=businessCopy(locale);
  const {app}=props, {kind,slots}=app;
  const [picker,setPicker]=useState<number>(),[refs,setRefs]=useState<(CastPortrait|undefined)[]>([props.initial]);
  const [input,setInput]=useState(""),[instruction,setInstruction]=useState(app.instruction);
  const [modelId,setModel]=useState(props.current),[size,setSize]=useState(""),[length,setLength]=useState<number>(),[audio,setAudio]=useState(false);
  const mode=slots===2?"first-last-frame":"image-to-video";
  const choices=props.models.filter(m=>m.modality===kind&&(!slots||m.supportsReferences)&&(kind!=="video"||
    (m.seedance?.modes.includes(mode)||m.dedicatedVideo?.modes.includes(mode)&&["kling4.5","magi2","happywan"].includes(m.dedicatedVideo.family))));
  const model=choices.find(m=>m.id===modelId)??choices[0];
  const options=(kind==="image"?model?.sizes:model?.resolutions)??[];
  const format=options.includes(size)?size:options[0];
  const min=model?.minSeconds??1,max=model?.maxSeconds??30;
  const seconds=length??(model?.defaultSeconds&&model.defaultSeconds>0?model.defaultSeconds:Math.min(max,Math.max(5,min)));
  const sound=!!model?.nativeAudioOnly||audio;
  const prompt=[input.trim(),instruction.trim()].filter(Boolean).join("\n");
  const ids=refs.flatMap(p=>p?[p.uploadId]:[]);
  const duplicate=ids.length!==new Set(ids).size;
  const required=kind==="text"||app.id==="image2";
  const limit=model?.promptMaxChars??12000;
  const params:BusinessSubmission["parameters"]={model:model?.id??"",prompt};
  let issue=!model?a.noModel:duplicate?a.same:!prompt||!instruction.trim()||required&&!input.trim()||ids.length!==slots?a.required:
    !checkBrief(prompt)||prompt.length>limit||/@[\p{L}\p{N}_]/u.test(prompt)?b.invalidRequest:"";
  if(model){
    try{
      if(kind==="image"){
        params.n=1;if(format)params.size=format;
        if(model.zImage){params.prompt_extend=false;buildBusinessZImagePayload(params,ids.length);}
      }else if(kind==="video"){
        params.mode=mode;params.seconds=seconds;params.resolution=format;
        if(!model.dedicatedVideo?.aspectRatioFromSource)params.aspect_ratio=model.aspectRatios?.includes("adaptive")?"adaptive":model.aspectRatios?.[0];
        if(model.supportsAudio)params.generate_audio=sound;
        const placeholders=ids.map((_,i)=>({type:"image" as const,url:"https://owned.invalid/image-"+i}));
        if(!issue){
          if(!Number.isInteger(seconds)||seconds<min||seconds>max)issue=b.invalidRequest;
          else if(model.seedance)buildBusinessSeedancePayload(params,placeholders);
          else buildBusinessDedicatedVideoPayload(params,placeholders);
        }
        if(model.seedance||model.dedicatedVideo?.supportsPersonalReferences)params.referenceOrder=ids.map(id=>"business:"+id);
      }else params.max_tokens=1024;
      if(ids.length)params.businessAssetIds=ids;
    }catch{issue=b.invalidRequest;}
  }
  function assign(i:number,p?:CastPortrait){
    setRefs(old=>{const next=old.slice();next[i]=p;return next;});setPicker(undefined);
  }
  if(picker!==undefined)return <div className={ui.picker}>
    <button type="button" disabled={props.busy} onClick={()=>setPicker(undefined)}>← {app.name}</button>
    {!!props.portraits?.length&&<details><summary>{h.cast}</summary><div className={css.stills}>{props.portraits.map(p=><button key={p.uploadId} type="button" disabled={props.busy} onClick={()=>assign(picker,p)}>
      <Image unoptimized src={preview(p.uploadId)} width={110} height={75} alt=""/><span>{p.name}</span></button>)}</div></details>}
    <BusinessAssets compact imageOnly onUploading={props.onBusy} onDeleted={d=>{
      setRefs(old=>old.map(p=>p?.uploadId===d.id?undefined:p));props.onDeleted(d);
    }} onSelect={p=>{if(!props.busy&&p.uploadId&&p.storageReady)assign(picker,{uploadId:p.uploadId,name:p.name});}}/>
  </div>;
  return <div className={ui.editor} data-app-form={app.id}>
    <aside><button type="button" onClick={props.back} aria-label={a.back}>← {a.back}</button>
      <Image src={(app.cover.startsWith("/")?app.cover:"/official-template-posters/"+app.cover)+".jpg"} alt={a.preview} width={600} height={335}/>
      <h3>{app.name}</h3><small>{a.needed}</small><strong>{app.input}</strong><small>{a.output}</small><strong>{app.output}</strong>
    </aside>
    <div className={css.fields}>
      {slots>0&&<div className={ui.slots}>{Array.from({length:slots},(_,i)=><div key={i}>
        <strong>{i?a.end:slots===2?a.first:app.input} *</strong>
        <button type="button" data-slot={i} onClick={()=>setPicker(i)}>{refs[i]?<>
          <Image src={preview(refs[i]!.uploadId)} alt="" unoptimized width={126} height={90}/><span>{refs[i]!.name} · {a.change}</span>
        </>:<>＋ {a.select}</>}</button>
        {refs[i]&&<button type="button" onClick={()=>assign(i)}>{a.remove}</button>}
      </div>)}</div>}
      <label>{required?app.input+" *":a.detail+" · "+a.optional}<textarea rows={3} value={input} placeholder={required?a.input:a.hint} onChange={e=>setInput(e.target.value)}/></label>
      {props.prompt.trim()&&!input&&<button type="button" onClick={()=>setInput(props.prompt)}>{a.previous}</button>}
      <label>{a.prompt}<textarea rows={3} value={instruction} onChange={e=>setInstruction(e.target.value)}/></label>
      <div className={css.grid}>
        <label>{b.model}<select value={model?.id??""} onChange={e=>{setModel(e.target.value);setLength(undefined);setSize("");setAudio(false);}}>
          {choices.map(m=><option key={m.id} value={m.id}>{m.displayName}{m.nsfw?" · 18+":""}</option>)}</select></label>
        {!!options.length&&<label>{kind==="image"?a.format:t.res}<select value={format} onChange={e=>setSize(e.target.value)}>{options.map(v=><option key={v}>{v}</option>)}</select></label>}
        {kind==="video"&&<label>{t.duration}<input type="number" value={seconds||""} min={min} max={max} onChange={e=>setLength(Number(e.target.value))}/></label>}
        {kind==="video"&&model?.supportsAudio&&<label className={css.check}><input type="checkbox" checked={sound} disabled={model.nativeAudioOnly} onChange={e=>setAudio(e.target.checked)}/>{t.audio}</label>}
      </div>
      <small>{prompt.length} / {limit}</small>
      {!issue&&model&&<BusinessPricePreview requestId={JSON.stringify([model.id,format,seconds,sound,slots])} locale={locale} onSettled={settled}
        settings={{model:model.id,kind,seconds:params.seconds,resolution:params.resolution,aspect:params.aspect_ratio,size:params.size,count:params.n,audio:params.generate_audio,videoInput:false,referenceCount:slots,rewrite:false}}/>}
      {issue&&<span role="status">{issue}</span>}
      <button type="button" className={css.primary+" "+ui.review} data-app-review="" disabled={!!issue||props.blocked} onClick={()=>props.review({kind,parameters:params,clientRequestId:crypto.randomUUID()})}>{a.next} ↗</button>
    </div>
  </div>;
}
