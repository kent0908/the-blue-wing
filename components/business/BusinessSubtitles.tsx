"use client";

import { useEffect, useRef, useState } from "react";
import { parseSrt,toSrt,validCues,type Cue } from "@/lib/businessSubtitles";
import { useLocale } from "@/lib/i18n/client";
import {extras} from "@/lib/i18n/businessExtras";
import {appCopy} from "@/lib/i18n/businessApps";
import {productionCopy} from "@/lib/i18n/businessProduction";
import {toolsCopy} from "@/lib/i18n/businessTools";
import type {BusinessGeneration} from "./types";
import ui from "./BusinessApps.module.css";
import css from "./BusinessCreativeTools.module.css";

export default function BusinessSubtitles({jobs,onBack,source}:{jobs:BusinessGeneration[];onBack:()=>void;source:string}){
  const l=useLocale(),a=appCopy[l],t=productionCopy[l],s=toolsCopy[l];
  const [url,setUrl]=useState(source),[duration,setDuration]=useState(Infinity),[time,setTime]=useState(0);
  const [error,setError]=useState(false),[cues,setCues]=useState<Cue[]>([]),[pending,setPending]=useState<Cue[]>();
  const player=useRef<HTMLVideoElement>(null);
  useEffect(()=>()=>{if(url.startsWith("blob:"))URL.revokeObjectURL(url);},[url]);
  const x=extras[l],task=useRef<AbortController|null>(null);
  const [language,setLanguage]=useState(l.startsWith("zh")?"zh":l);
  const [working,setWorking]=useState(false),[speechError,setSpeechError]=useState(false);
  useEffect(()=>()=>task.current?.abort(),[]);
  async function recognize(){
    if(task.current||!url)return;
    const run=new AbortController(),signal=AbortSignal.any([run.signal,AbortSignal.timeout(900000)]);
    task.current=run;setWorking(true);setSpeechError(false);
    let worker:Worker|undefined;
    try{
      const src=new URL(url,location.href);
      if(src.origin!==location.origin||src.protocol!=="blob:"&&!src.pathname.startsWith("/api/business/")||duration>600)throw Error();
      const check=await fetch("/api/business/production?view=gallery",{cache:"no-store",signal});
      if(!check.ok||!Array.isArray((await check.json()).samples))throw Error();
      const r=await fetch(src,{signal,cache:"no-store"});
      if(!r.ok||Number(r.headers.get("content-length"))>100000000)throw Error();
      const bytes=await r.blob();
      if(bytes.size>100000000)throw Error();
      const audio=await new OfflineAudioContext(1,1,16000).decodeAudioData(await bytes.arrayBuffer());
      if(audio.duration>600)throw Error();
      const mono=new Float32Array(audio.length);
      for(let i=0;i<audio.numberOfChannels;i++){
        const channel=audio.getChannelData(i);
        for(let n=0;n<mono.length;n++)mono[n]+=channel[n]/audio.numberOfChannels;
      }
      signal.throwIfAborted();
      const lines=await new Promise<Cue[]>((resolve,reject)=>{
        worker=new Worker(new URL("./businessSpeech.worker.ts",import.meta.url),{type:"module"});
        signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
        worker.onmessage=e=>resolve(e.data);
        worker.onerror=reject;
        worker.postMessage({mono,language},[mono.buffer]);
      });
      signal.throwIfAborted();
      if(!lines.length)throw Error();
      if(cues.length)setPending(lines);else setCues(lines);
    }catch{if(!run.signal.aborted)setSpeechError(true);}
    finally{worker?.terminate();task.current=null;setWorking(false);}
  }
  const active=cues.findIndex(c=>time>=c.start&&time<c.end);
  const valid=validCues(cues,duration);
  function load(video:string){
    if(video===url)return;
    task.current?.abort();setSpeechError(false);setPending(undefined);setDuration(Infinity);setTime(0);setError(false);setUrl(video);
  }
  function add(){
    const start=Math.round(Math.max(time,cues.at(-1)?.end||0)*1000)/1000;
    setCues([...cues,{start,end:Math.min(Math.round(duration*1000)/1000,start+2),text:""}]);
  }
  async function read(file:File){
    try{
      if(file.size>2*1024*1024)throw Error();
      const lines=parseSrt(await file.text());
      if(cues.length)setPending(lines);else setCues(lines);
      setError(false);
    }catch{setPending(undefined);setError(true);}
  }
  function save(){
    if(!valid)return;
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([toSrt(cues)],{type:"application/x-subrip;charset=utf-8"}));
    link.download="Blue-Wing.srt";link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  function edit(i:number,patch:Partial<Cue>){setCues(cues.map((c,j)=>i===j?{...c,...patch}:c));}
  const clips=jobs.filter(j=>j.kind==="video"&&j.status==="completed"&&j.videoUrl);
  return <div className={ui.captions} data-captions="">
    <div className={css.fields}>
      <button type="button" onClick={onBack}>{a.back}</button>
      <h3>{a.captions}</h3>
      <div className={ui.player}>
        {url&&<video key={url} src={url} controls playsInline ref={player} onLoadedMetadata={e=>setDuration(e.currentTarget.duration)}
          onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onError={()=>setError(true)}/>}
        {active>=0&&<span>{cues[active].text}</span>}
      </div>
      {clips.length>0&&<label>{s.reel}<select value={clips.some(j=>j.videoUrl===url)?url:""} onChange={e=>load(e.target.value)}>
        <option value="" disabled>{a.pick}</option>{clips.map(j=><option key={j.id} value={j.videoUrl}>{j.model} · {new Date(j.createdAt).toLocaleString(l)}</option>)}</select></label>}
      <label>{x.file}<input type="file" accept="video/*,audio/*" onChange={e=>{const f=e.target.files?.[0];if(f)load(URL.createObjectURL(f));e.target.value="";}}/></label>
      <label>{x.language}<select data-speech-language="" value={language} disabled={working} onChange={e=>setLanguage(e.target.value)}>
        <option value="zh">中文</option><option value="en">English</option><option value="ja">日本語</option><option value="ko">한국어</option>
      </select></label>
      <small>{x.hint}</small>
      {working?<><span role="status">{x.working}</span><button type="button" onClick={()=>task.current?.abort()}>{x.cancel}</button></>:
        <button type="button" className={css.primary} disabled={!url||!Number.isFinite(duration)||duration>600||!!pending} onClick={()=>void recognize()}>{x.speech}</button>}
      {speechError&&<span role="alert">{x.fail}</span>}
      <label>{a.read}<input type="file" disabled={working} accept=".srt" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f);e.target.value="";}}/></label>
      {pending&&<div className={css.tabs}><button type="button" onClick={()=>{setCues(pending);setPending(undefined);}}>{a.replace}</button><button type="button" onClick={()=>setPending(undefined)}>{t.close}</button></div>}
      {error&&<span role="alert">{a.invalidFile}</span>}
      <small>{a.localOnly}</small>
    </div>
    <div className={css.fields}>
      {cues.map((c,i)=><div key={i} className={ui.cue} data-active={i===active}>
        <div className={css.tabs}><button type="button" disabled={!url||!Number.isFinite(c.start)} onClick={()=>{if(player.current)player.current.currentTime=c.start;}}>{i+1} · {a.jump}</button>
          <button type="button" onClick={()=>setCues(cues.filter((_,j)=>i!==j))}>{a.remove}</button></div>
        <div className={css.grid}>{(["start","end"] as const).map(k=><label key={k}>{k==="start"?a.inTime:a.outTime}
          <input type="number" min="0" step=".001" value={Number.isFinite(c[k])?c[k]:""} onChange={e=>edit(i,{[k]:e.target.valueAsNumber})}/></label>)}</div>
        <textarea rows={2} aria-label={a.line+" "+(i+1)} value={c.text} onChange={e=>edit(i,{text:e.target.value})}/>
      </div>)}
      {!!cues.length&&!valid&&<span role="alert">{a.badTime}</span>}
      <div className={css.tabs}>
        <button type="button" disabled={working||Math.max(time,cues.at(-1)?.end??0)>=duration} onClick={add}>＋ {a.cue}</button>
        <button type="button" className={css.primary} disabled={!valid} onClick={save}>{a.write}</button>
      </div>
    </div>
  </div>;
}
