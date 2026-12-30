"use client";
import Image from "next/image";
import BusinessDialog from "./BusinessDialog";
import {useState,useCallback,useEffect,useRef} from "react";
import {useLocale} from "@/lib/i18n/client";
import {extras} from "@/lib/i18n/businessExtras";
import {appCopy} from "@/lib/i18n/businessApps";
import css from "./BusinessCreativeTools.module.css";
import ui from "./BusinessApps.module.css";
type Share={id:string;name:string;company:string;type:string;sent:boolean;recipient?:string};
type Target={id:string;name:string};
const base="/api/business/production/library";
function legacy(key:string){
  try{
    const data=JSON.parse(localStorage.getItem(key)??"[]");
    return Array.isArray(data)?data.filter(x=>typeof x==="string").slice(0,24):[];
  }catch{return [];}
}
export function useLibrary(key:string){
  const [saved,setSaved]=useState<string[]>([]),[pinned,setPinned]=useState<string[]>([]);
  const [shares,setShares]=useState<Share[]>([]),[pending,setPending]=useState(false),[error,setError]=useState(false);
  const [target,setTarget]=useState<Target>();
  const active=useRef<AbortController|null>(null);
  const refresh=useCallback(async (body?:Record<string,unknown>)=>{
    if(active.current)return false;
    const controller=new AbortController();
    active.current=controller;
    setPending(true);setError(false);
    try{
      const old=body?[]:[...legacy(key+"saved"),...legacy(key+"cast").map(id=>"cast:"+id)];
      const data=body??(old.length?{action:"import",items:old}:undefined);
      const r=await fetch(base,{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
        ...(data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{})});
      if(!r.ok)throw Error();
      const result:{items:string[];shares:Share[]}=await r.json();
      if(controller.signal.aborted)return false;
      if(!Array.isArray(result.items)||!Array.isArray(result.shares))throw Error();
      const ids=result.items.filter(id=>id.startsWith("cast:")).map(id=>id.slice(5));
      setPinned(prev=>prev.join()===ids.join()?prev:ids);
      setSaved(result.items);setShares(result.shares);
      if(old.length)try{localStorage.removeItem(key+"saved");localStorage.removeItem(key+"cast");}catch{}
      return true;
    }catch{if(!controller.signal.aborted){setError(true);if(!body)setShares([]);}return false;}
    finally{if(active.current===controller){active.current=null;setPending(false);}}
  },[key]);
  useEffect(()=>{
    const sync=()=>{void refresh();};
    sync();window.addEventListener("focus",sync);
    return ()=>{window.removeEventListener("focus",sync);active.current?.abort();active.current=null;};
  },[refresh]);
  function favorite(id:string){void refresh({action:saved.includes(id)?"remove":"favorite",id});}
  return {shares,saved,pinned,error,pending,refresh,target,setTarget,favorite,pin:(id:string)=>favorite("cast:"+id)};
}
export default function BusinessSharing({account,lib,clip}:{account:string;lib:ReturnType<typeof useLibrary>;clip:(url:string)=>void}){
  const locale=useLocale(),x=extras[locale],a=appCopy[locale];
  const [receiver,setReceiver]=useState("");
  const {target,setTarget,shares,pending,refresh}=lib;
  const [sent,setSent]=useState(false);
  const rows=shares.filter(item=>item.sent===sent);
  return <section className={ui.shared}>
    <div className={css.tabs}><strong>{x.shared}</strong>
      <button type="button" aria-pressed={!sent} onClick={()=>setSent(false)}>{x.received} · {shares.filter(s=>!s.sent).length}</button>
      <button type="button" aria-pressed={sent} onClick={()=>setSent(true)}>{x.sent} · {shares.filter(s=>s.sent).length}</button>
      <button type="button" disabled={pending} onClick={()=>void refresh()}>{x.refresh}</button>
    </div>
    <small>{x.mine}　<code>{account}</code></small>
    {rows.length?<div className={ui.sharedRows}>{rows.map(item=>{
      const src=base+"/"+item.id;
      return <article key={item.id}>
        {!sent&&(item.type==="video"?<video controls playsInline preload="metadata" src={src}/>:item.type==="audio"?<audio controls preload="none" src={src}/>:<Image unoptimized width={300} height={180} alt={item.name} src={src}/>)}
        <strong>{item.name}</strong><small>{item.company} {item.recipient}</small>
        {sent?<button type="button" disabled={pending} onClick={()=>void refresh({action:"revoke",id:item.id})}>{x.revoke}</button>:<>
          <a href={src} download={item.name}>{x.get} ↓</a>
          {item.type==="video"&&<button type="button" onClick={()=>clip(src)}>{a.captions} ↗</button>}
        </>}
      </article>;
    })}</div>:<small>{x.none}</small>}
    {target&&<BusinessDialog title={x.share} busy={pending} onClose={()=>{setTarget(undefined);setReceiver("");}}><div className={css.fields} data-share-dialog="">
      <strong>{target.name}</strong><label>{x.to}<input autoFocus value={receiver} onChange={e=>setReceiver(e.target.value)} autoComplete="off"/></label>
      <small>{x.confirm}</small>{lib.error&&<small role="alert">{x.error}</small>}
      <div className={css.tabs}><button type="button" disabled={pending} onClick={()=>{setTarget(undefined);setReceiver("");}}>{x.cancel}</button>
      <button type="button" className={css.primary} disabled={pending||!receiver.trim()||receiver.trim()===account} onClick={async()=>{
        if(await refresh({action:"share",id:target.id,recipient:receiver.trim().toLowerCase()})){setReceiver("");setTarget(undefined);setSent(true);}
      }}>{x.share}</button></div>
    </div></BusinessDialog>}
  </section>;
}
