"use client";

import {useState} from "react";
import type {CanvasNode} from "@/lib/canvas/types";
import {pasteLabels} from "@/lib/i18n/businessPaste";
import {useLocale} from "@/lib/i18n/client";
import BusinessDialog from "./BusinessDialog";
import styles from "./BusinessImagePaste.module.css";

export default function BusinessVideoOverview({shots,focus}:{shots:CanvasNode[];focus:(id:string)=>void}){
  const t=pasteLabels[useLocale()];
  const [active,setActive]=useState<string>();
  const [failed,setFailed]=useState<string>();
  const videos=shots.filter(n=>n.output?.kind==="video"&&n.output.url);
  const index=videos.findIndex(n=>n.id===active),shot=videos[index];
  const title=(n:CanvasNode)=>String(n.data.shotTitle||n.data.title||n.data.prompt||t.shot).slice(0,80);
  return <>
    <button type="button" className={styles.watch} disabled={!videos.length} onClick={()=>setActive(videos[0]?.id)}>{t.watch} · {videos.length}/{shots.length}</button>
    {shot?.output?.kind==="video"&&<BusinessDialog title={t.watch} onClose={()=>setActive(undefined)} className={styles.overview}>
      <div className={styles.cinema}>
        <div>
          <video key={shot.id} src={shot.output.url} playsInline controls autoPlay onError={()=>setFailed(shot.id)}
            onLoadedData={()=>setFailed(undefined)} onEnded={()=>{if(index+1<videos.length)setActive(videos[index+1].id)}}/>
          {failed===shot.id&&<p role="alert">{t.empty}</p>}
          <div className={styles.tools}>
            <button type="button" disabled={!index} onClick={()=>setActive(videos[index-1].id)}>{t.prev}</button>
            <button type="button" disabled={index===videos.length-1} onClick={()=>setActive(videos[index+1].id)}>{t.next}</button>
            <button type="button" onClick={()=>{setActive(undefined);focus(shot.id)}}>{t.jump}</button>
          </div>
        </div>
        <nav>{shots.map((n,i)=><button type="button" key={n.id} aria-pressed={n.id===active} disabled={n.output?.kind!=="video"||!n.output.url}
          onClick={()=>setActive(n.id)}>{String(i+1).padStart(2,"0")}　{title(n)}{n.output?.kind!=="video"?" · "+t.empty:""}</button>)}</nav>
      </div>
      <button type="button" className={styles.watch} onClick={()=>setActive(undefined)}>{t.close}</button>
    </BusinessDialog>}
  </>;
}
