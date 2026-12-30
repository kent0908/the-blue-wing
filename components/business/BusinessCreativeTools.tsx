"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n/client";
import { appCopy } from "@/lib/i18n/businessApps";
import { toolsCopy } from "@/lib/i18n/businessTools";
import { businessCopy } from "@/lib/i18n/business";
import { plannerCatalog, checkBrief } from "@/lib/canvas/workflowAgent";
import { eligibleStills, frameParameters, storyboard, splitScenes, MAX_SHOTS, type Shot } from "@/lib/canvas/businessStoryboard";
import { modelLabel } from "@/lib/modelLabel";
import BusinessDialog from "./BusinessDialog";
import BusinessProduction, {type Section} from "./BusinessProduction";
import BusinessAdultDeclaration from "./BusinessAdultDeclaration";
import type {BusinessAssetDeletion} from "./BusinessAssets";
import { productionCopy } from "@/lib/i18n/businessProduction";
import type {CastPortrait} from "@/lib/canvas/businessStoryboard";
import type { BusinessGeneration, BusinessKind, BusinessModel, BusinessSubmission } from "./types";
import css from "./BusinessCreativeTools.module.css";

type Props = {
  controls:Ref<{open:(section:Section)=>void;close:()=>void}>;
  accountId:string;
  history:()=>void;
  models: BusinessModel[];
  kind: BusinessKind;
  selected?: BusinessModel;
  prompt: string;
  limit: number;
  change: (value:string)=>void;
  jobs: BusinessGeneration[];
  text?: string;
  blocked: boolean;
  onReview: (request:BusinessSubmission)=>void;
  reviewing: boolean;
  adult:boolean;
  onVerified:()=>Promise<void>;
  switchKind:(k:BusinessKind)=>void;
  openLibrary:()=>void;
  deleted:(d:BusinessAssetDeletion)=>void;
};

export default function BusinessCreativeTools(props:Props) {
  const {models,kind,prompt,selected}=props;
  const locale=useLocale(), t=toolsCopy[locale], b=businessCopy(locale), router=useRouter();
  const labels=productionCopy[locale];
  const [tool,setTool]=useState<"skills"|"board"|"frame"|"hub"|"verify">();
  const [section,setSection]=useState<Section>("gallery");
  const [cast,setCast]=useState<CastPortrait>();
  const [backToBoard,setBackToBoard]=useState(false);
  function open(section:Section){
    setBackToBoard(tool==="board");setSection(section);setTool("hub");
  }
  const [skill,setSkill]=useState(0);
  const [target,setTarget]=useState<BusinessKind>();
  const skillKind=target??kind;
  const [undo,setUndo]=useState<{before:string;after:string;kind:BusinessKind}>();
  const [name,setName]=useState(""),[look,setLook]=useState(""),[script,setScript]=useState("");
  const [shots,setShots]=useState<Shot[]>([]),[ratio,setRatio]=useState("16:9");
  const [image,setImage]=useState(""),[video,setVideo]=useState("");
  const [error,setError]=useState(""),[saving,setSaving]=useState(false);
  const lock=useRef(false);
  const [frame,setFrame]=useState(""),[motion,setMotion]=useState("");
  const [duration,setDuration]=useState(5),[resolution,setResolution]=useState(""),[sound,setSound]=useState(false);
  const catalog=plannerCatalog(models,models);
  const imageId=catalog.image.find(m=>m.id===image)?.id ?? catalog.image[0]?.id ?? "";
  const videoChoice=catalog.video.find(m=>m.id===video) ?? catalog.video.find(m=>m.id===selected?.id) ?? catalog.video[0];
  const [min,max]=videoChoice?.seconds ?? [1,30];
  const skills=skillKind==="image"?t.imageSkills:skillKind==="text"?t.textSkills:t.videoSkills;
  const skillLimit=skillKind===kind?props.limit:models.find(m=>m.modality===skillKind)?.promptMaxChars??12000;
  const addition=skills[skill][1];
  const combined=[prompt,addition].filter(Boolean).join("\n");
  const compatible=kind==="video" && selected && catalog.video.some(m=>m.id===selected.id);
  const stills=compatible?eligibleStills(props.jobs,selected):[];
  const active=stills.find(job=>job.id===frame);
  const choice=selected?.resolutions?.includes(resolution)?resolution:selected?.dedicatedVideo?.defaultResolution ?? selected?.resolutions?.[0];
  const maxMotion=selected?.promptMaxChars??12000;
  const lines=splitScenes(script);
  const overflow=shots.length+lines.length>MAX_SHOTS || lines.some(s=>s.length>600);
  const total=shots.reduce((sum,s)=>sum+s.seconds,0);
  const close=()=>{if(!lock.current){setTool(undefined);setError("");}};
  const shot=(scene:string,i:number):Shot=>({scene,camera:t.moves[i%t.moves.length],seconds:Math.max(min,Math.min(5,max))});
  const edit=(i:number,patch:Partial<Shot>)=>{
    setShots(shots.map((s,j)=>j===i?{...s,...patch}:s));setError("");
  };
  const move=(i:number,j:number)=>{
    const next=shots.slice();
    next.splice(j,0,...next.splice(i,1));setShots(next);
  };
  async function create(){
    if(lock.current||!videoChoice||lines.length) return;
    let draft;
    try{draft=storyboard(name,look,shots,imageId,videoChoice.id,ratio,catalog,cast);}
    catch{setError(t.invalid);return;}
    lock.current=true;setSaving(true);setError("");
    try{
      const response=await fetch("/api/business/workflows",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:draft.name,graph:draft.graph}),signal:AbortSignal.timeout(30000)});
      const id=(await response.json()).workflow?.id;
      if(!response.ok||typeof id!=="string"||!/^[a-f0-9-]{36}$/i.test(id)) throw Error();
      router.push("/business/workflows/"+id);
    }catch{setError(t.failed);setSaving(false);lock.current=false;}
  }
  function review(){
    if(!active||!selected||!compatible||props.blocked||!motion.trim()||!checkBrief(motion)||motion.length>maxMotion||
      !Number.isInteger(duration)||duration<(selected.minSeconds??1)||duration>(selected.maxSeconds??30)||!choice) return;
    close();
    props.onReview({clientRequestId:crypto.randomUUID(),kind:"video",
      parameters:frameParameters(selected,active.id,motion,duration,choice,sound)});
  }

  useImperativeHandle(props.controls,()=>({open,close}));
  if(!props.adult) return <div className={css.tools}>
    <button type="button" onClick={()=>setTool("verify")}>{labels.hub} · 18+</button>
    {tool==="verify"&&<BusinessDialog title={labels.hub} onClose={close}>
      <BusinessAdultDeclaration copy={b} onVerified={async()=>{await props.onVerified();close();}}/>
      <button type="button" onClick={close}>{t.cancel}</button>
    </BusinessDialog>}
  </div>;
  return <div className={css.tools} data-business-tools="">
    <button type="button" className={css.hub} onClick={()=>open("gallery")}>{labels.hub} ↗</button>
    <button type="button" data-app-launch="" onClick={()=>open("apps")}>{appCopy[locale].hall}</button>
    {tool==="hub"&&<BusinessProduction start={section} fromBoard={backToBoard} accountId={props.accountId} jobs={props.jobs}
      models={models} current={selected?.id} prompt={prompt} blocked={props.blocked} review={props.onReview}
      onHistory={()=>{close();props.history();}} draft={!!(shots.length||script||name||look)}
      onClose={()=>backToBoard?setTool("board"):close()}
      onBoard={()=>setTool("board")} onFrame={compatible?()=>setTool("frame"):undefined}
      onDeleted={d=>{props.deleted(d);if(cast?.uploadId===d.id)setCast(undefined);}}
      onLibrary={()=>{close();props.openLibrary();}}
      onCast={p=>{setCast(p);setError("");setTool("board");}}
      onSkill={(k,index)=>{setTarget(k);setSkill(index);setTool("skills");}}
      onCopy={sample=>{
        setName(sample.name);setLook(sample.look);setScript("");setShots(sample.scenes.map(shot));
        setError("");setTool("board");
      }}/>}
    <button type="button" onClick={()=>{setTarget(undefined);setTool("skills");}}>{t.presets}</button>
    <button type="button" onClick={()=>setTool("board")}>{t.board}</button>
    {compatible && <button type="button" onClick={()=>{setDuration(v=>v>=(selected.minSeconds??1)&&v<=(selected.maxSeconds??30)?v:Math.max(1,selected.minSeconds??5));setTool("frame");}}>{t.frame}</button>}
    {undo && kind===undo.kind && prompt===undo.after && <button type="button" title={t.appended} onClick={()=>{props.change(undo.before);setUndo(undefined);}}>{t.undo}</button>}
    {tool==="skills" && <BusinessDialog className={css.dialog} title={t.presets} onClose={close}>
      <div className={css.tabs}>{skills.map(([title],i)=><button type="button" key={title} aria-pressed={skill===i} onClick={()=>setSkill(i)}>{title}</button>)}</div>
      <p className={css.sample}>{addition}</p>
      {kind!==skillKind&&<p>{labels.switchNote}</p>}
      <div className={css.footer}><span>{combined.length} / {skillLimit}</span>
        <button type="button" onClick={close}>{t.cancel}</button>
        <button type="button" className={css.primary} disabled={props.blocked||combined.length>skillLimit||prompt.endsWith(addition)}
          onClick={()=>{if(skillKind!==kind)props.switchKind(skillKind);setUndo({before:prompt,after:combined,kind:skillKind});props.change(combined);close();}}>{t.use}</button>
      </div>
    </BusinessDialog>}
    {tool==="board" && <BusinessDialog className={css.dialog} title={t.board} onClose={close} busy={saving}>
      <div className={css.scroll}>
      <fieldset disabled={saving} className={css.fields}>
        <div className={css.grid}>
          <label>{t.name}<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
          <label>{t.ratio}<select value={ratio} onChange={e=>setRatio(e.target.value)}>{["16:9","9:16","1:1"].map(r=><option key={r}>{r}</option>)}</select></label>
        </div>
        <label>{t.look}<input value={look} placeholder={t.lookHint} maxLength={320} onChange={e=>setLook(e.target.value)}/></label>
        <div className={css.tabs}>
          <button type="button" onClick={()=>open("gallery")}>{labels.gallery}</button>
          <button type="button" onClick={()=>open("cast")}>{labels.cast}</button>
          <button type="button" onClick={()=>open("assets")}>{labels.assets}</button>
        </div>
        {cast&&<>
          <div className={css.portrait}>
            <Image unoptimized src={"/api/business/provider-assets/uploads/"+cast.uploadId+"/preview"} alt={cast.name} width={62} height={72}/>
            <label>{labels.role}<input maxLength={80} value={cast.name} onChange={e=>setCast({...cast,name:e.target.value})}/></label>
            <button type="button" aria-label={labels.remove} onClick={()=>setCast(undefined)}>×</button>
          </div>
          <p>{labels.castNote}</p>
        </>}
        <label>{t.script}<textarea rows={shots.length?2:4} placeholder={t.input} value={script} onChange={e=>{setScript(e.target.value);setError("");}}/></label>
        <div className={css.tabs}>
          {!shots.length&&!script&&<button type="button" onClick={()=>{if(!name)setName(t.exampleName);setScript(t.example.join("\n"));}}>{t.sample}</button>}
          {prompt.trim()&&!script&&<button type="button" onClick={()=>setScript(prompt)}>{t.load}</button>}
          {props.text&&!script&&<button type="button" onClick={()=>setScript(props.text??"")}>{t.text}</button>}
          <button type="button" disabled={!lines.length||overflow} onClick={()=>{setShots([...shots,...lines.map((s,i)=>shot(s,shots.length+i))]);setScript("");}}>{shots.length?t.append:t.import}</button>
          <button type="button" disabled={shots.length>=MAX_SHOTS||!!lines.length} onClick={()=>setShots([...shots,shot("",shots.length)])}>＋ {t.add}</button>
        </div>
        {overflow && <p role="alert">{t.size}</p>}
        {shots.map((s,i)=><div className={css.shot} key={i} data-shot="">
          <div className={css.order}><strong>{i+1}</strong>
            {cast&&<label className={css.check}><input type="checkbox" checked={s.useCast!==false} onChange={e=>edit(i,{useCast:e.target.checked})}/>{labels.credit}</label>}
            <button type="button" aria-label={t.up+" "+(i+1)} disabled={!i} onClick={()=>move(i,i-1)}>↑</button>
            <button type="button" aria-label={t.down+" "+(i+1)} disabled={i===shots.length-1} onClick={()=>move(i,i+1)}>↓</button>
            <button type="button" aria-label={t.remove+" "+(i+1)} onClick={()=>setShots(shots.filter((_,j)=>i!==j))}>×</button>
          </div>
          <textarea aria-label={t.still+" "+(i+1)} rows={2} maxLength={600} value={s.scene} onChange={e=>edit(i,{scene:e.target.value})}/>
          <div className={css.camera}>
            <label>{t.camera}<select value={s.camera} onChange={e=>edit(i,{camera:e.target.value})}>{t.moves.map(m=><option key={m}>{m}</option>)}</select></label>
            <label>{t.duration}<input type="number" min={min} max={max} required value={s.seconds||""} onChange={e=>edit(i,{seconds:Number(e.target.value)})}/></label>
          </div>
        </div>)}
        <div className={css.grid}>
          <label>{t.image}<select value={imageId} onChange={e=>setImage(e.target.value)}>{catalog.image.map(m=><option key={m.id} value={m.id}>{modelLabel(m.id)}</option>)}</select></label>
          <label>{t.video}<select value={videoChoice?.id??""} onChange={e=>setVideo(e.target.value)}>{catalog.video.map(m=><option key={m.id} value={m.id}>{modelLabel(m.id)} · {m.resolution}</option>)}</select></label>
        </div>
        <p>{t.free} {t.private}</p>
        {(!imageId||!videoChoice)&&<p role="alert">{t.unavailable}</p>}
        {shots.length>0 && lines.length>0 && !overflow && <p>{t.unadded}</p>}
      </fieldset>
      </div>
      {cast&&shots.length>0&&shots.every(s=>s.useCast===false)&&<p role="alert">{labels.required}</p>}
      {error&&<p role="alert">{error}</p>}
      <div className={css.footer}><strong>{shots.length} {t.shots} · {total} {t.seconds}</strong>
        <button type="button" onClick={close} disabled={saving}>{t.cancel}</button>
        <button type="button" className={css.primary} disabled={saving||!!cast&&(!cast.name.trim()||shots.every(s=>s.useCast===false))||!!lines.length||!name.trim()||!imageId||!videoChoice||!shots.length||shots.some(s=>!s.scene.trim()||!Number.isInteger(s.seconds)||s.seconds<min||s.seconds>max)} onClick={create}>{saving?t.saving:t.saved}</button>
      </div>
    </BusinessDialog>}
    {tool==="frame" && compatible && !props.reviewing && <BusinessDialog className={css.dialog} title={t.frame} onClose={close}>
      <div className={css.scroll}>
      <p>{selected.displayName} · {t.pick}</p>
      {stills.length?<div className={css.stills}>{stills.map(job=><button type="button" key={job.id} aria-pressed={active?.id===job.id} onClick={()=>setFrame(job.id)}>
        <Image src={job.images![0].url} width={150} height={100} unoptimized alt={job.prompt}/>
        <span>{modelLabel(job.model)}</span></button>)}</div>:<p>{t.missing}</p>}
      <div className={css.fields}>
        <label>{t.motion}<textarea rows={3} value={motion} maxLength={maxMotion} onChange={e=>setMotion(e.target.value)} placeholder={t.moves[1]}/></label>
        <div className={css.grid}>
          <label>{t.duration} ({selected.minSeconds}–{selected.maxSeconds})<input type="number" value={duration||""} min={selected.minSeconds} max={selected.maxSeconds} onChange={e=>setDuration(Number(e.target.value))}/></label>
          <label>{t.res}<select value={choice} onChange={e=>setResolution(e.target.value)}>{selected.resolutions?.map(r=><option key={r}>{r}</option>)}</select></label>
        </div>
        {selected.supportsAudio && <label className={css.check}><input type="checkbox" checked={!!selected.nativeAudioOnly||sound} disabled={selected.nativeAudioOnly} onChange={e=>setSound(e.target.checked)}/>{t.audio}</label>}
        {!checkBrief(motion)&&<p role="alert">{b.keyWarning}</p>}
      </div>
      </div>
      <div className={css.footer}><span>{active?t.first:""}</span>
        <button type="button" onClick={close}>{t.cancel}</button>
        <button type="button" className={css.primary} disabled={!active||props.blocked||!choice||motion.length>maxMotion||!motion.trim()||!checkBrief(motion)||!Number.isInteger(duration)||duration<(selected.minSeconds??1)||duration>(selected.maxSeconds??30)} onClick={review}>{t.check}</button>
      </div>
    </BusinessDialog>}
  </div>;
}
