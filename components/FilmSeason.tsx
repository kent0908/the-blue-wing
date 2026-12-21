"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "@/lib/i18n/client";
import { simplifyChinese } from "@/lib/i18n/simplifyChinese";
import { DRAFT_COPY } from "@/lib/i18n/draft";
import { boards } from "@/lib/seasonOne";
import css from "./FilmSeason.module.css";

const zh = { all: "完整片單", prev: "上一部", next: "下一部", close: "關閉", archive: "往期放映", concept: "分鏡提案", film: "短片", models: "商務影片模型", play: "播放全片", season: "本季放映" };
const labels = {
  "zh-Hant": zh, "zh-Hans": simplifyChinese(zh),
  en: { all: "Programme", prev: "Previous", next: "Next", close: "Close", archive: "Past screenings", concept: "Film concept", film: "Short film", models: "Business video models", play: "Watch film", season: "Now showing" },
  ja: { all: "作品一覧", prev: "前へ", next: "次へ", close: "閉じる", archive: "過去の上映", concept: "絵コンテ案", film: "短編映画", models: "ビジネス動画モデル", play: "本編を観る", season: "上映中" },
};
const films = [
  {index:0, file:"wind", time:"0:15", lines:["橘千夏畫下第一筆，風把翅膀翻到了紙外。","Chinatsu draws a line. The wind lifts a wing off the page.","千夏が引いた一本の線。風が紙の上から翼をさらう。"]},
  {index:1, file:"ridge", time:"0:07", lines:["浪頭合攏之前，還夠吸一口氣。","One breath before the wave folds over.","波が閉じる前に、ひと呼吸。"]},
  {index:4, file:"whale", time:"0:12", lines:["小林陽太先聽見了海。抬頭時，鯨已游過屋頂。","Yota hears the sea. A whale glides over the rooftops.","陽太が海の音に気づく。見上げると、屋根の上に鯨がいた。"]},
  {index:11, file:"wash", time:"0:08", lines:["小鴨敲敲玻璃。裡面也敲了一下。","A duck taps the glass. Something taps back.","アヒルがガラスをつつく。中からも、こつん。"]},
  {index:14, file:"train", time:"0:10", lines:["末班車進了隧道。黑澤玲奈始終望著窗外。","The last train enters a tunnel. Rina never looks away from the window.","終電がトンネルに入る。玲奈はずっと窓の外を見ている。"]},
] as const;
const Show = createContext<(index: number | "list") => void>(() => {});
const InRoom = createContext(false);
const number = (n:number) => String(n + 1).padStart(2, "0");
function useFilm(index:number) {
  const locale = useLocale();
  const [slot, sheet, tile, model, tw, en, ja, note, english, japanese] = boards[index];
  const local = (t:string,e:string,j:string) => locale==="en" ? e : locale==="ja" ? j : locale==="zh-Hans" ? simplifyChinese(t) : t;
  const film=films.find(f=>f.index===index);
  return {slot,sheet,tile,title:local(tw,en,ja),description:film?local(film.lines[0],film.lines[1],film.lines[2]):local(note,english,japanese),en,film,
    format:model==="S" ? (film?"Seedance 2.6 · 4K → 1080p":"Seedance 2.6 · 4K") : "Kling 4.5 Preview · 1080p", t:labels[locale]};
}
function Frame({index}:{index:number}) {
  const {sheet,tile,title,film} = useFilm(index);
  if(film)return <Image src={`/season-one/${film.file}.jpg`} alt={title} fill unoptimized className={css.still}/>;
  return <span className={css.frame} data-sheet={sheet} data-tile={tile}>
    <Image src={`/season-one/${sheet}.png`} width={1672} height={941} alt={title} sizes="1672px"/>
  </span>;
}

function ProgrammeItem({index,select}:{index:number;select:()=>void}){
  const {title,t,film}=useFilm(index);
  return <button onClick={select}><span className={css.thumb}><Frame index={index}/></span>
    <span>{title}<small>{film ? t.film+" · "+film.time : t.concept}</small></span></button>;
}

export function ScreeningRoom({children}:{children:ReactNode}) {
  const [index,setIndex]=useState<number|"list"|null>(null);
  const modal=useRef<HTMLDialogElement>(null);
  const {title,description,format,t,film}=useFilm(typeof index==="number"?index:0);
  const step=(by:number)=>setIndex(value=>typeof value==="number"?(value+by+boards.length)%boards.length:value);
  useEffect(()=>{
    if(index!==null){
      modal.current?.scrollTo(0,0);
      modal.current?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});
    }
  },[index]);
  return <Show.Provider value={i=>{setIndex(i);modal.current?.showModal();}}>
    <InRoom.Provider value={index!==null}>{children}</InRoom.Provider>
    <dialog ref={modal} className={css.modal} aria-label={t.all} onClose={()=>setIndex(null)}
      onClick={e=>{if(e.target===modal.current)modal.current.close();}}
      onKeyDown={e=>{if(e.target instanceof HTMLVideoElement)return;if(e.key==="ArrowLeft")step(-1);if(e.key==="ArrowRight")step(1);}}>
      {index==="list" && <>
        <div className={css.top}><span>{t.all} ({boards.length})</span><button aria-label={t.close} onClick={()=>modal.current?.close()}>×</button></div>
        <div className={css.list}>{boards.map(([slot],i)=><ProgrammeItem key={slot} index={i} select={()=>setIndex(i)}/>)}</div>
      </>}
      {typeof index==="number" && <>
        <div className={css.top}><span>{film?t.film:t.concept}　{number(index)} / {boards.length}</span>
          <button aria-label={t.close} onClick={()=>modal.current?.close()}>×</button></div>
        <div className={css.screen}>{film?<video key={film.file} controls playsInline autoPlay aria-label={title}
          poster={`/season-one/${film.file}.jpg`} src={`/season-one/${film.file}.mp4`}/>:<Frame index={index}/>}</div>
        <div className={css.bottom}>
          <div aria-live="polite"><strong>{title}</strong><small>{format}</small><p>{description}</p></div>
          <div className={css.arrows}><button aria-label={t.prev} onClick={()=>step(-1)}>←</button><button aria-label={t.next} onClick={()=>step(1)}>→</button></div>
        </div>
      </>}
    </dialog>
  </Show.Provider>;
}

function Selection({index,active,select}:{index:number;active:boolean;select:()=>void}){
  const {title,film}=useFilm(index);
  return <button aria-pressed={active} aria-label={title} onClick={select}>
    <span className={css.thumb}><Frame index={index}/><small>{film?.time}</small></span>
    <span className={css.name}>{title}</span>
  </button>;
}
function Premiere({landing=false}:{landing?:boolean}){
  const [index,setIndex]=useState(0);
  const open=useContext(Show);
  const inRoom=useContext(InRoom);
  const {title,t,en,film}=useFilm(index);
  const copy=DRAFT_COPY[useLocale()];
  const player=useRef<HTMLVideoElement>(null);
  const [paused,setPaused]=useState(true);
  const [manual,setManual]=useState<boolean|null>(null);
  const [visible,setVisible]=useState(false);
  const [reduced,setReduced]=useState(true);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const video=player.current!;
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>setReduced(media.matches);
    update();
    media.addEventListener("change",update);
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:.1});
    observer.observe(video);
    return ()=>{observer.disconnect();media.removeEventListener("change",update);};
  },[]);
  useEffect(()=>{
    const video=player.current!;
    if(visible && !inRoom && (manual??!reduced) && !failed){
      void video.play().catch(()=>{if(video.paused)setPaused(true);});
    }else video.pause();
    return ()=>video.pause();
  },[index,manual,reduced,inRoom,visible,failed]);
  if(!film)return null;
  const base="/season-one/"+film.file;
  const Heading=landing?"h1":"h2";
  return <section className={landing?css.cover:css.home} aria-label={t.season}>
    <div className={css.main} data-film={film.file}>
      <video ref={player} src={base+".mp4"} poster={base+".jpg"} muted loop playsInline preload="metadata" aria-hidden="true"
        onTimeUpdate={({currentTarget:video})=>{
          // Shift the crop under the feather wipe, before Chinatsu appears in the wide shot.
          video.toggleAttribute("data-wide",film.file==="wind" && video.currentTime>=9.6);
        }}
        onPlay={()=>setPaused(false)} onPause={()=>setPaused(true)} onError={()=>setFailed(true)} />
      {failed && <Frame index={index}/>}
      <div className={css.headline} aria-live="polite">
        <span>{title===en?"The Blue Wing":en}</span>
        <Heading>{title}</Heading>
        <button onClick={()=>open(index)}><span aria-hidden="true">▶</span> {t.play}　{film.time}</button>
      </div>
      <button className={css.pause} aria-label={failed?copy.retry:paused?copy.play:copy.pause} onClick={()=>{
        if(failed){setFailed(false);player.current?.load();}
        setManual(paused);
        if(paused)void player.current?.play().catch(()=>setPaused(true));
      }}>{failed?"↻":paused?"▶":"Ⅱ"}</button>
    </div>
    <div className={css.folio}>
      <span>{t.season} <i>({films.length})</i></span>
      <button onClick={()=>open("list")}>{t.all} ({boards.length})　↗</button>
    </div>
    <div className={css.row}>{films.map(f=><Selection key={f.file} index={f.index} active={index===f.index}
      select={()=>{if(index===f.index){open(index);return;}setFailed(false);setManual(true);setIndex(f.index);}}/>)}</div>
  </section>;
}
export function Cover(){return <Premiere landing/>;}

export function FilmTile({slot}:{slot:string}) {
  const index=boards.findIndex(b=>b[0]===slot);
  const open=useContext(Show);
  if(index<0)return null;
  return <button className={css.tile} onClick={()=>open(index)}><Frame index={index}/><Caption index={index}/></button>;
}
function Caption({index}:{index:number}) {
  const {title,t,film}=useFilm(index);
  return <span className={css.caption}><span><small>{film?t.film+" · "+film.time:t.concept}</small>{title}</span><span>{film?"▶":"↗"}</span></span>;
}

export function HomeSeason() {
  const t=labels[useLocale()];
  return <>
    <Premiere/>
    <nav aria-label={t.models} className={css.models}>
      <span>{t.models}</span>
      {([["SIRAYA-Seedance-2.6","Seedance 2.6"],["kling-4.5-preview","Kling 4.5 Preview"],["magi-2","MAGI-2"]] as const).map(([id,name])=>
        <Link key={id} href={`/business?kind=video&model=${id}`}>{name} ↗</Link>)}
    </nav>
  </>;
}

export function Archive({children}:{children:ReactNode}) {
  const [expanded,setExpanded]=useState(false);
  const t=labels[useLocale()];
  return <details className={css.archive} onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary>{t.archive}</summary>{expanded && children}
  </details>;
}
