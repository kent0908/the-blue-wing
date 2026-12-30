"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import { useLocale } from "@/lib/i18n/client";
import { businessCopy } from "@/lib/i18n/business";
import { toolsCopy } from "@/lib/i18n/businessTools";
import { productionCopy, type Sample } from "@/lib/i18n/businessProduction";
import type { CastPortrait } from "@/lib/canvas/businessStoryboard";
import BusinessDialog from "./BusinessDialog";
import BusinessAssets, {type BusinessAssetDeletion} from "./BusinessAssets";
import css from "./BusinessCreativeTools.module.css";
import type { BusinessKind } from "./types";

export type Section="gallery"|"apps"|"cast"|"assets";
type Props={
  start:Section; draft:boolean; onClose:()=>void; onCopy:(s:Sample)=>void;
  onCast:(c:CastPortrait)=>void; onLibrary:()=>void; onDeleted:(d:BusinessAssetDeletion)=>void;
  onBoard:()=>void; onFrame? :()=>void;
  onSkill:(kind:BusinessKind,index:number)=>void; kinds:BusinessKind[];
};

export default function BusinessProduction(props:Props) {
  const locale=useLocale(),t=productionCopy[locale],s=toolsCopy[locale],b=businessCopy(locale);
  const [tab,setTab]=useState<Section>(props.start);
  const [samples,setSamples]=useState<Sample[]>(), [portraits,setPortraits]=useState<CastPortrait[]>();
  const [selected,setSelected]=useState<Sample>(), [confirm,setConfirm]=useState(false);
  const [query,setQuery]=useState(""), [busy,setBusy]=useState(false), [failed,setFailed]=useState<Section>();
  const skills=props.kinds.flatMap(kind=>(kind==="text"?s.textSkills:kind==="video"?s.videoSkills:s.imageSkills)
    .map(([label,text],index)=>({kind,index,label,text}))).filter(a=>(a.label+" "+a.text).toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(()=>{
    if(tab!=="gallery"&&tab!=="cast")return;
    const controller=new AbortController();
    fetch("/api/business/production?view="+tab,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:"no-store"})
      .then(async r=>{
        if(!r.ok)throw Error();
        const body=await r.json();
        if(controller.signal.aborted)return;
        if(tab==="gallery"&&Array.isArray(body.samples))setSamples(body.samples);
        else if(tab==="cast"&&Array.isArray(body.cast))setPortraits(body.cast);
        else throw Error();
      }).catch(()=>{if(!controller.signal.aborted)setFailed(tab);});
    return ()=>controller.abort();
  },[tab,locale]);
  function navigate(next:Section){
    if(busy||next===tab)return;
    setFailed(undefined);setSelected(undefined);setConfirm(false);setTab(next);
  }
  return <BusinessDialog title={t.hub} onClose={props.onClose} busy={busy} className={css.dialog+" "+css.production}>
    <div className={css.tabs}>
      {(["gallery","apps","cast","assets"] as const).map(k=><button key={k} type="button" disabled={busy} aria-pressed={tab===k} onClick={()=>navigate(k)}>{t[k]}</button>)}
    </div>
    <div className={css.scroll} key={tab+selected?.poster} data-production={tab}>
      {failed===tab?<p role="alert">{t.unavailable}</p>:tab==="gallery"?(selected?<article className={css.read}>
        <Image src={"/official-template-posters/"+selected.poster+".jpg"} alt="" width={640} height={360}/>
        <h3>{selected.name}</h3><p>{selected.look}</p>
        <ol>{selected.scenes.map(scene=><li key={scene}>{scene}</li>)}</ol>
      </article>:samples?<div className={css.gallery}>{samples.map(item=>
        <button type="button" key={item.name} onClick={()=>setSelected(item)}>
          <Image src={"/official-template-posters/"+item.poster+".jpg"} alt="" width={640} height={360}/>
          <small>{item.category} · {item.scenes.length} {s.shots}</small>
          <strong>{item.name}</strong><span>{item.scenes[0]}</span><b>{t.view} ↗</b>
        </button>)}</div>:<p>{b.loading}</p>)
      :tab==="apps"?<>
        <div className={css.fields}><input type="search" aria-label={t.search} placeholder={t.search} value={query} onChange={e=>setQuery(e.target.value)}/></div>
        {!query.trim()&&<div className={css.tabs} style={{marginTop:12}}>
          <button type="button" onClick={props.onBoard}>{s.board} ↗</button>
          {props.onFrame&&<button type="button" onClick={props.onFrame}>{s.frame} ↗</button>}
        </div>}
        <div className={css.apps}>{skills.map(a=><button type="button" key={a.kind+a.index} onClick={()=>props.onSkill(a.kind,a.index)}>
          <strong>{a.label} ↗</strong><span>{a.text}</span>
        </button>)}</div>
        {!skills.length&&<p>{t.none}</p>}
      </>:tab==="cast"?<>
        <p>{t.rights}</p>
        <button type="button" className={css.primary} onClick={()=>navigate("assets")}>＋ {t.newRole}</button>
        <p>{t.recent}</p>
        {portraits?.length?<div className={css.stills}>{portraits.map(p=><button type="button" key={p.uploadId} onClick={()=>props.onCast(p)}>
          <Image src={"/api/business/provider-assets/uploads/"+p.uploadId+"/preview"} alt="" unoptimized width={150} height={100}/>
          <span>{p.name}</span></button>)}</div>:<p>{portraits?t.empty:b.loading}</p>}
      </>:<>
        <p>{t.hint}</p>
        <BusinessAssets compact imageOnly onUploading={setBusy} onDeleted={d=>{
          setPortraits(prev=>prev?.filter(p=>p.uploadId!==d.id));props.onDeleted(d);
        }} onSelect={asset=>{
          if(!busy&&asset.storageReady&&asset.uploadId)props.onCast({uploadId:asset.uploadId,name:asset.name.replace(/\.[^.]+$/,"")||asset.name});
        }}/>
      </>}
    </div>
    <div className={css.footer}><span>{t.private}</span>
      {selected?<><button type="button" onClick={()=>{setSelected(undefined);setConfirm(false)}}>{t.back}</button>
        <button type="button" className={css.primary} onClick={()=>{if(props.draft&&!confirm)setConfirm(true);else props.onCopy(selected)}}>{confirm?t.replace:t.select}</button></>
        :<>{tab==="assets"&&<button type="button" disabled={busy} onClick={props.onLibrary}>{t.library}</button>}
          <button type="button" disabled={busy} onClick={props.onClose}>{t.close}</button></>}
    </div>
  </BusinessDialog>;
}
