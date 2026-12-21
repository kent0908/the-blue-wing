"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { useLocale } from "@/lib/i18n/client";
import { simplifyChinese } from "@/lib/i18n/simplifyChinese";
import { boards } from "@/lib/seasonOne";
import css from "./FilmSeason.module.css";

const zh = { all: "全部分鏡", prev: "上一張", next: "下一張", close: "關閉", archive: "往期放映", concept: "分鏡提案", models: "商務影片模型", notes: "導演筆記" };
const labels = {
  "zh-Hant": zh, "zh-Hans": simplifyChinese(zh),
  en: { all: "All concepts", prev: "Previous", next: "Next", close: "Close", archive: "Past screenings", concept: "Film concept", models: "Business video models", notes: "Director’s notes" },
  ja: { all: "全絵コンテ", prev: "前へ", next: "次へ", close: "閉じる", archive: "過去の上映", concept: "絵コンテ案", models: "ビジネス動画モデル", notes: "監督ノート" },
};
const Show = createContext<(index: number) => void>(() => {});
const number = (n:number) => String(n + 1).padStart(2, "0");
function useFilm(index:number) {
  const locale = useLocale();
  const [slot, sheet, tile, model, tw, en, ja, note, english, japanese] = boards[index];
  const local = (t:string,e:string,j:string) => locale==="en" ? e : locale==="ja" ? j : locale==="zh-Hans" ? simplifyChinese(t) : t;
  return {slot,sheet,tile,title:local(tw,en,ja),description:local(note,english,japanese),en,
    format:model==="S" ? "Seedance 2.6 · 4K" : "Kling 4.5 Preview · 1080p", t:labels[locale]};
}

function Frame({index,priority=false}:{index:number;priority?:boolean}) {
  const {sheet,tile,title} = useFilm(index);
  return <span className={css.frame} data-sheet={sheet} data-tile={tile}>
    <Image src={`/season-one/${sheet}.png`} width={1672} height={941} alt={title} priority={priority} sizes={sheet===5 ? "(max-width: 760px) 1100px, 100vw" : "1672px"} />
  </span>;
}

export function ScreeningRoom({children}:{children:ReactNode}) {
  const [index,setIndex]=useState(0);
  const modal=useRef<HTMLDialogElement>(null);
  const {title,description,format,t}=useFilm(index);
  const step=(by:number)=>setIndex(value=>(value+by+boards.length)%boards.length);
  return <Show.Provider value={i=>{setIndex(i);modal.current?.showModal();}}>
    {children}
    <dialog ref={modal} className={css.modal} aria-label={t.notes}
      onClick={e=>{if(e.target===modal.current)modal.current.close();}}
      onKeyDown={e=>{if(e.key==="ArrowLeft")step(-1);if(e.key==="ArrowRight")step(1);}}>
      <div className={css.top}><span>{t.concept}　{number(index)} / {boards.length}</span>
        <button aria-label={t.close} onClick={()=>modal.current?.close()}>×</button></div>
      <div className={css.screen}><Frame index={index}/></div>
      <div className={css.bottom}>
        <div aria-live="polite"><strong>{title}</strong><small>{format}</small><p>{description}</p></div>
        <div className={css.arrows}><button aria-label={t.prev} onClick={()=>step(-1)}>←</button><button aria-label={t.next} onClick={()=>step(1)}>→</button></div>
      </div>
    </dialog>
  </Show.Provider>;
}

export function Cover() {
  const open=useContext(Show);
  const {title,t}=useFilm(0);
  return <section className={css.cover}>
    <Frame index={0} priority/>
    <div className={css.lockup}><h1>The Blue Wing</h1>
      <button onClick={()=>open(0)}>{title}　/　{t.concept}　↗</button></div>
  </section>;
}

export function FilmTile({slot}:{slot:string}) {
  const index=boards.findIndex(b=>b[0]===slot);
  const open=useContext(Show);
  if(index<0)return null;
  return <button className={css.tile} onClick={()=>open(index)}><Frame index={index}/><Caption index={index}/></button>;
}
function Caption({index}:{index:number}) {
  const {title,t}=useFilm(index);
  return <span className={css.caption}><span><small>{t.concept}</small>{title}</span><span>↗</span></span>;
}

export function HomeSeason() {
  const [index,setIndex]=useState(1);
  const open=useContext(Show);
  const {title,t,description}=useFilm(index);
  return <section className={css.home} aria-label={t.concept}>
    <button className={css.main} onClick={()=>open(index)}>
      <Frame index={index} priority/>
      <span className={css.headline}><strong>{title}</strong><span>{t.concept} ↗</span></span>
    </button>
    <div className={css.folio}>
      <div className={css.note}><p aria-live="polite">{description}</p><button onClick={()=>open(index)}>{t.all} ({boards.length})　↗</button></div>
      <div className={css.row}>{[1,2,3,4].map(n=><button key={n} aria-pressed={index===n} onClick={()=>setIndex(n)}><Frame index={n}/></button>)}</div>
    </div>
    <nav aria-label={t.models} className={css.models}>
      <span>{t.models}</span>
      {([["SIRAYA-Seedance-2.6","Seedance 2.6"],["kling-4.5-preview","Kling 4.5 Preview"],["magi-2","MAGI-2"]] as const).map(([id,name])=>
        <Link key={id} href={`/business?kind=video&model=${id}`}>{name} ↗</Link>)}
    </nav>
  </section>;
}

export function Archive({children}:{children:ReactNode}) {
  const [expanded,setExpanded]=useState(false);
  const t=labels[useLocale()];
  return <details className={css.archive} onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary>{t.archive}</summary>{expanded && children}
  </details>;
}
