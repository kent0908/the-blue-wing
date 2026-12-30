"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import { useLocale } from "@/lib/i18n/client";
import { businessCopy } from "@/lib/i18n/business";
import { toolsCopy } from "@/lib/i18n/businessTools";
import { appCopy } from "@/lib/i18n/businessApps";
import { productionCopy, type Sample } from "@/lib/i18n/businessProduction";
import type { CastPortrait } from "@/lib/canvas/businessStoryboard";
import BusinessDialog from "./BusinessDialog";
import BusinessAssets, {type BusinessAssetDeletion} from "./BusinessAssets";
import BusinessAppForm,{preview,type AppContext,type AppEntry} from "./BusinessAppForm";
import css from "./BusinessCreativeTools.module.css";
import ui from "./BusinessApps.module.css";
import type { BusinessKind, BusinessGeneration } from "./types";
import BusinessSharing,{useLibrary} from "./BusinessSharing";
import {extras} from "@/lib/i18n/businessExtras";
import BusinessSubtitles from "./BusinessSubtitles";

export type Section="gallery"|"apps"|"cast"|"assets";
type Props=AppContext & {
  start:Section; jobs:BusinessGeneration[]; draft:boolean; onClose:()=>void; onCopy:(s:Sample)=>void;
  onCast:(c:CastPortrait)=>void; onLibrary:()=>void; onHistory:()=>void; accountId:string;
  onBoard:()=>void; onFrame? :()=>void; fromBoard:boolean;
  onSkill:(kind:BusinessKind,index:number)=>void;
};
function stored(key:string):string[]{
  try{const data=JSON.parse(localStorage.getItem(key)??"[]");return Array.isArray(data)?data.filter(x=>typeof x==="string").slice(0,80):[];}catch{return [];}
}
const covers=["cut-in","/official-characters/mio","/official-canvas-previews/104","/home-films/sound","/season-one/train","/season-one/ridge","/official-canvas-previews/114-demo","rack-focus","/official-canvas-previews/106","/season-one/wind"];
const kinds=["image","video","text"] as const;
export default function BusinessProduction(props:Props) {
  const locale=useLocale(),t=productionCopy[locale],s=toolsCopy[locale],b=businessCopy(locale),a=appCopy[locale];
  const [clip,setClip]=useState<string>();
  const [tab,setTab]=useState<Section>(props.start);
  const [samples,setSamples]=useState<Sample[]>(), [portraits,setPortraits]=useState<CastPortrait[]>();
  const [selected,setSelected]=useState<Sample>(), [confirm,setConfirm]=useState(false);
  const [query,setQuery]=useState(""), [busy,setBusy]=useState(false), [failed,setFailed]=useState(false);
  const [filter,setFilter]=useState("all"),[mode,setMode]=useState<"apps"|"skills"|"mine"|"recent">("apps");
  const [detail,setDetail]=useState<AppEntry>(),[initial,setInitial]=useState<CastPortrait>();
  const [casting,setCasting]=useState(props.fromBoard),[warn,setWarn]=useState(false);
  const key="bw.production.v2."+props.accountId+".";
  const [recent,setRecent]=useState(()=>stored(key+"recent"));
  const lib=useLibrary(key),{pinned,pin,favorite}=lib,x=extras[locale];
  const saved=lib.saved.filter(id=>!id.startsWith("cast:"));
  function remember(suffix:string,list:string[],set:(items:string[])=>void){
    set(list);try{localStorage.setItem(key+suffix,JSON.stringify(list));}catch{setWarn(true);}
  }
  function record(id:string){remember("recent",[id,...recent.filter(v=>v!==id)].slice(0,10),setRecent);}
  const entries:AppEntry[]=kinds.flatMap((kind,k)=>(kind==="text"?s.textSkills:kind==="video"?s.videoSkills:s.imageSkills).map(([name,instruction],index)=>({
    id:kind+index,kind,index,name,instruction,cover:covers[k*3+index],output:a.titles[k*3+index],
    input:kind==="text"?a.story:kind==="video"?a.first:index===0?a.product:index===1?a.cast:a.scene,
    slots:kind==="text"||kind==="image"&&index===2?0:1
  })));
  entries.push({id:"transition",kind:"video",index:3,name:a.firstLast,instruction:a.transition,cover:covers[9],output:a.video,input:a.first+" + "+a.end,slots:2});
  const q=query.trim().toLowerCase(),matches=(value:string)=>value.toLowerCase().includes(q);
  const visible=entries.filter(x=>(mode!=="skills"||props.models.some(m=>m.modality===x.kind))&&(filter==="all"||filter===x.kind)&&matches([x.name,x.instruction,x.input,x.output,a[x.kind]].join(" "))&&
    (mode==="mine"?saved.includes(x.id):mode==="recent"?recent.includes(x.id):mode==="skills"?x.index!==3:true));
  if(mode==="recent")visible.sort((x,y)=>recent.indexOf(x.id)-recent.indexOf(y.id));
  useEffect(()=>{
    if(tab!=="gallery"&&tab!=="cast"&&tab!=="apps")return;
    const controller=new AbortController();
    const view=tab==="gallery"?"gallery":"cast";
    const params=new URLSearchParams({view});
    if(view==="cast"&&pinned.length)params.set("pinned",pinned.join(","));
    fetch("/api/business/production?"+params,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:"no-store"})
      .then(async r=>{
        if(!r.ok)throw Error();
        const body=await r.json();
        if(controller.signal.aborted)return;
        if(view==="gallery"&&Array.isArray(body.samples))setSamples(body.samples);
        else if(view==="cast"&&Array.isArray(body.cast))setPortraits(body.cast);
        else throw Error();
      }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[tab,locale,pinned]);
  function navigate(next:Section,role=false){
    if(busy)return;lib.setTarget(undefined);
    setFailed(false);setSelected(undefined);setDetail(undefined);setInitial(undefined);setConfirm(false);setClip(undefined);setTab(next);
    setQuery("");setFilter("all");setCasting(role||props.fromBoard);
  }
  function deleted(d:BusinessAssetDeletion){
    setPortraits(prev=>prev?.filter(p=>p.uploadId!==d.id));void lib.refresh();props.onDeleted(d);
  }
  function launch(item:AppEntry,p?:CastPortrait){
    setTab("apps");setDetail(item);setInitial(p);record(item.id);
  }
  const search=(hint:string)=><div className={css.fields}><input type="search" aria-label={hint} placeholder={hint} value={query} onChange={e=>setQuery(e.target.value)}/></div>;
  const empty=<div className={ui.empty}>{a.empty} <button type="button" onClick={()=>{setQuery("");setFilter("all");setMode("apps")}}>{a.reset}</button></div>;
  const results=samples?.filter(x=>matches([x.name,x.category,x.look,...x.scenes].join(" ")));
  const people=portraits?.filter(p=>matches(p.name)&&(filter!=="mine"||pinned.includes(p.uploadId)));
  const arts=(p:CastPortrait)=><Image unoptimized src={preview(p.uploadId)} alt={p.name} width={180} height={180}/>;
  const tools=mode==="apps"&&(filter==="all"||filter==="tools")?[{name:a.captions,run:()=>setClip(""),cover:"film-noir"},{name:s.board,run:props.onBoard,cover:"canvas-keyframes"},{name:s.frame,run:props.onFrame,cover:"orbit"}].filter(x=>x.run&&matches(x.name)):[];
  return <BusinessDialog title={t.hub} onClose={props.onClose} busy={busy} className={css.dialog+" "+css.production+" "+ui.hub}>
    <div className={css.tabs}>
      {(["apps","gallery","cast","assets"] as const).map(k=><button key={k} type="button" disabled={busy} aria-pressed={tab===k} onClick={()=>navigate(k)}>{k==="apps"?a.hall:t[k]}</button>)}
    </div>
    <div className={css.scroll} key={tab+(selected?.poster??detail?.id??(clip!==undefined?"captions":""))} data-production={tab}>
      {clip!==undefined?<BusinessSubtitles jobs={props.jobs} source={clip} onBack={()=>setClip(undefined)}/>:failed?<p role="alert">{t.unavailable}</p>:tab==="gallery"?(selected?<article className={css.read}>
        <Image src={"/official-template-posters/"+selected.poster+".jpg"} alt="" width={640} height={360}/>
        <h3>{selected.name}</h3><p>{selected.look}</p>
        <ol>{selected.scenes.map((scene,i)=><li key={scene}><small>{String(i+1).padStart(2,"0")}　{s.moves[i%s.moves.length]}</small><div>{scene}</div></li>)}</ol>
      </article>:samples?<>{search(a.find)}<div className={css.gallery}>{results?.map(item=>
        <button type="button" key={item.name} onClick={()=>setSelected(item)}>
          <Image src={"/official-template-posters/"+item.poster+".jpg"} alt="" width={640} height={360}/>
          <small>{item.category} · {item.scenes.length} {s.shots}</small>
          <strong>{item.name}</strong><span>{item.scenes[0]}</span><b>{t.view} ↗</b>
        </button>)}</div>{!results?.length&&empty}</>:<p>{b.loading}</p>)
      :tab==="apps"?(!portraits?<p>{b.loading}</p>:detail?<BusinessAppForm {...props} app={detail} initial={initial} portraits={portraits} onDeleted={deleted} busy={busy} onBusy={setBusy} back={()=>{setDetail(undefined);setInitial(undefined);}}/>:<>
        <div className={ui.toolbar}>
          <div className={ui.filters}>{(["apps","skills","mine","recent"] as const).map(k=><button type="button" key={k} aria-pressed={mode===k} onClick={()=>{setMode(k);setFilter("all");setQuery("");}}>{a[k]}{k==="mine"?" · "+saved.length:""}</button>)}</div>
          {search(t.search)}
        </div>
        <div className={ui.filters}>{(["all",...kinds,"tools"] as const).map(k=>k==="tools"&&mode!=="apps"?null:<button key={k} type="button" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{a[k]}</button>)}</div>
        <div className={ui.grid}>{visible.map(item=><article key={item.id} data-app={item.id}>
          <button type="button" className={ui.cover} onClick={()=>mode==="skills"?props.onSkill(item.kind,item.index):launch(item)} aria-label={item.name+" · "+(mode==="skills"?s.presets:a.inspect)}>
            {item.id==="image2"?<span className={ui.contact}>{["camera","in-medias-res","overhead","film-grain","composition","cutaway","color-grade","poetic-realism","dissolve"].map(x=><Image key={x} src={"/official-template-posters/"+x+".jpg"} width={130} height={75} alt=""/>)}</span>
            :<Image src={(item.cover.startsWith("/")?item.cover:"/official-template-posters/"+item.cover)+".jpg"} alt="" width={480} height={270}/>}
          </button>
          <div className={ui.meta}><small>{a[item.kind]}　/　{item.output}</small><h3>{item.name}</h3>
          {mode==="skills"?<p>{item.instruction}</p>:<span>{a.needed} · {item.input}</span>}</div>
          <div className={ui.actions}>
            <button type="button" disabled={lib.pending} aria-pressed={saved.includes(item.id)} aria-label={saved.includes(item.id)?a.unsave:a.save} onClick={()=>favorite(item.id)}>{saved.includes(item.id)?"★":"☆"}</button>
            <button type="button" onClick={()=>mode==="skills"?props.onSkill(item.kind,item.index):launch(item)} disabled={!props.models.some(m=>m.modality===item.kind)}>{mode==="skills"?s.use:a.start} ↗</button>
          </div>
        </article>)}
        {tools.map(tool=><article key={tool.name}><button type="button" className={ui.cover} onClick={tool.run}><Image src={"/official-template-posters/"+tool.cover+".jpg"} alt={tool.name} width={480} height={270}/></button>
          <div className={ui.meta}><small>{a.tools}</small><h3>{tool.name}</h3></div><div className={ui.actions}><button type="button" onClick={tool.run}>{a.open} ↗</button></div></article>)}
        </div>{!visible.length&&!tools.length&&empty}
      </>):tab==="cast"?<>
        <div className={ui.toolbar}><div className={ui.filters}>
          <button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>{a.all}</button>
          <button type="button" aria-pressed={filter==="mine"} onClick={()=>setFilter("mine")}>{a.bookmark}</button>
          <button type="button" className={css.primary} onClick={()=>navigate("assets",true)}>＋ {t.newRole}</button></div>
          {search(a.findCast)}</div>
        <p>{t.rights}</p>
        {people?.length?<div className={ui.cast}>{people.map(p=><article key={p.uploadId}>
          <button type="button" onClick={()=>props.onCast(p)}>{arts(p)}<strong>{p.name}</strong><span>{s.board} ↗</span></button>
          <div className={ui.actions}><button type="button" disabled={lib.pending} aria-pressed={pinned.includes(p.uploadId)} onClick={()=>pin(p.uploadId)}>{pinned.includes(p.uploadId)?a.unpin:a.pin}</button>
          <button type="button" onClick={()=>launch(entries[1],p)}>{s.imageSkills[1][0]} ↗</button></div>
        </article>)}</div>:<p>{portraits?t.empty:b.loading}</p>}
      </>:<>
        {casting&&<p>{t.rights}</p>}
        {!casting&&<BusinessSharing account={props.accountId} lib={lib} clip={setClip}/>}
        <BusinessAssets compact extraAction={asset=><>
          {!casting&&asset.storageReady&&asset.uploadId&&<button type="button" disabled={busy||lib.pending} onClick={()=>lib.setTarget({id:asset.uploadId!,name:asset.name})}>{x.share}</button>}
          {asset.type==="video"&&(asset.storageReady&&asset.uploadId||asset.providerReady)?
          <button type="button" disabled={busy} onClick={()=>setClip(asset.uploadId&&asset.storageReady?preview(asset.uploadId):"/api/business/provider-assets/"+encodeURIComponent(asset.id)+"/preview")}>{a.captions} ↗</button>
          :asset.storageReady&&asset.uploadId&&asset.type==="image"&&<>
          <button type="button" disabled={busy||lib.pending} onClick={()=>pin(asset.uploadId!)} aria-pressed={pinned.includes(asset.uploadId)}>{pinned.includes(asset.uploadId)?a.unpin:a.pin} · {t.cast}</button>
          {!casting&&<button type="button" disabled={busy} onClick={()=>launch(entries[0],{uploadId:asset.uploadId!,name:asset.name})}>{s.imageSkills[0][0]} ↗</button>}
        </>}</>} imageOnly={casting} onUploading={setBusy} onDeleted={deleted} onSelect={casting?asset=>{
          if(!busy&&asset.storageReady&&asset.uploadId)props.onCast({uploadId:asset.uploadId,name:asset.name.replace(/\.[^.]+$/,"")||asset.name});
        }:undefined}/>
      </>}
    </div>
    <div className={css.footer}><span role="status">{lib.error?x.error:warn?a.unavailable:clip!==undefined?a.localOnly:tab==="apps"&&!detail||tab==="cast"?a.local:tab==="assets"&&!casting?x.shared:t.private}</span>
      {selected?<><button type="button" onClick={()=>{setSelected(undefined);setConfirm(false)}}>{t.back}</button>
        <button type="button" className={css.primary} onClick={()=>{if(props.draft&&!confirm)setConfirm(true);else props.onCopy(selected)}}>{confirm?t.replace:t.select}</button></>
        :<>{tab==="assets"&&<button type="button" disabled={busy} onClick={props.onLibrary}>{t.library}</button>}
          {tab==="apps"&&<button type="button" disabled={busy} onClick={props.onHistory}>{a.results} ↗</button>}
          <button type="button" disabled={busy} onClick={props.onClose}>{t.close}</button></>}
    </div>
  </BusinessDialog>;
}
