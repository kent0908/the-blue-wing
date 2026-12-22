"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { BusinessModel } from "../business/types";
import { useLocale } from "@/lib/i18n/client";
import { agentCopy } from "@/lib/i18n/workflowAgent";
import { modelLabel } from "@/lib/modelLabel";
import { inputTokenBudget } from "@/lib/retailMeter";
import { creditsFromRateCard, type RateCardEntry } from "@/lib/pricing";
import { notifyCreditsUpdated } from "@/lib/creditEvents";
import { publicCatalog } from "@/lib/publicPicker";
import { plannerCatalog, planRequest, compilePlan, checkBrief, PLAN_TOKENS, type Draft, type PlannerCatalog } from "@/lib/canvas/workflowAgent";
import styles from "./WorkflowAgent.module.css";

type Data = {catalog:PlannerCatalog; rates:RateCardEntry[]};
const jsonHeaders={"Content-Type":"application/json"};


async function businessPlan(model:string,prompt:string,requestId:string) {
  const url="/api/business/generations";
  const signal=AbortSignal.timeout(120000);
  const response=await fetch(url,{method:"POST",headers:{...jsonHeaders,Prefer:"respond-async"},signal,
    body:JSON.stringify({clientRequestId:requestId,kind:"text",parameters:{model,prompt,max_tokens:PLAN_TOKENS}})});
  if(!response.ok) throw Error("request");
  let {generation:job}=await response.json();
  const id=job?.id;
  if(!id || job.clientRequestId!==requestId) throw Error("request");
  while(job.status==="submitting"||job.status==="processing"){
    await new Promise(resolve=>setTimeout(resolve,1800));
    const poll=await fetch(url+"/"+encodeURIComponent(id),{cache:"no-store",signal});
    if(!poll.ok) throw Error("request");
    job=(await poll.json()).generation;
    if(job?.id!==id || job?.clientRequestId!==requestId) throw Error("request");
  }
  if(job.status!=="completed") throw Error("request");
  return job.text as string;
}

export default function WorkflowAgent({models}:{models?:BusinessModel[]}) {
  const router=useRouter(),locale=useLocale(),t=agentCopy[locale],id=useId();
  const business=models!==undefined;
  const [data,setData]=useState<Data>(),[reload,setReload]=useState(0);
  const [brief,setBrief]=useState(""),[selected,setSelected]=useState("");
  const [draft,setDraft]=useState<Draft>(),[error,setError]=useState(""),[receipt,setReceipt]=useState("");
  const [busy,setBusy]=useState<"plan"|"save"|null>(null);
  const lock=useRef(false),editor=useRef<HTMLTextAreaElement>(null),preview=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(business) return;
    const abort=new AbortController();
    const read=async(path:string)=>{
      const response=await fetch(path,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(20000)])});
      if(!response.ok) throw Error();
      return response.json();
    };
    Promise.all([read("/api/models"),read("/api/rates")]).then(([a,b])=>{
      if(!abort.signal.aborted)setData({catalog:plannerCatalog(publicCatalog(a.models,b.rates)),rates:b.rates});
    }).catch(()=>{if(!abort.signal.aborted)setData({catalog:plannerCatalog([]),rates:[]});});
    return ()=>abort.abort();
  },[business,reload]);
  const catalog=models ? plannerCatalog(models,models) : data?.catalog;
  const model=catalog?.text.includes(selected)?selected:catalog?.text[0];
  const ready=!!(model && catalog && (catalog.image.length || catalog.video.length));
  const previous=draft?JSON.stringify({name:draft.name,steps:draft.steps}):undefined;
  const request=catalog && planRequest(locale,catalog,brief,previous);
  const prompt=request ? request.instruction+"\n"+request.input : "";
  const cost=!business && model && request && data ? creditsFromRateCard(data.rates,model,{maxTokens:PLAN_TOKENS,inputBound:inputTokenBudget(request.messages)}) : null;
  const available=ready && (business||cost!==null);
  const invalid=!checkBrief(brief+(previous??"")) ? t.secret : prompt.length>12000 ? t.tooLong : "";
  function refresh(){
    setData(undefined);setReload(n=>n+1);setError("");
  }
  async function plan(){
    if(!available||!catalog||!model||!request||lock.current||!brief.trim()||invalid) return;
    lock.current=true;setBusy("plan");setError("");setReceipt("");
    try{
      let raw:string;
      if(business){
        const requestId=crypto.randomUUID();
        setReceipt(t.request+" "+requestId);
        raw=await businessPlan(model,prompt,requestId);
      }else{
        const res=await fetch("/api/chat",{method:"POST",headers:{...jsonHeaders,"x-blue-wing-expected-credits":String(cost)},signal:AbortSignal.timeout(70000),
          body:JSON.stringify({model,messages:request.messages,max_tokens:PLAN_TOKENS,stream:false})});
        const body=await res.json();
        if(!res.ok){setError(res.status===402?t.balance:res.status===409?t.stale:t.failed);return;}
        raw=body.choices?.[0]?.message?.content;
        setReceipt(typeof body.creditsSpent==="number"?t.spent.replace("{n}",String(body.creditsSpent)):t.pending);
      }
      try{
        setDraft(compilePlan(raw,catalog,business));setBrief("");
        requestAnimationFrame(()=>{
          const panel=preview.current;
          if(!panel) return;
          panel.focus({preventScroll:true});
          // The app shell has nested scrollers. Keep the workspace header in view.
          for(let parent=panel.parentElement;parent && parent!==document.body;parent=parent.parentElement){
            if(!["auto","scroll"].includes(getComputedStyle(parent).overflowY) || parent.scrollHeight<=parent.clientHeight) continue;
            const offset=panel.getBoundingClientRect().top-parent.getBoundingClientRect().top;
            parent.scrollBy({top:offset-16,behavior:"instant"});
            break;
          }
        });
      }catch(e){
        const reason=e instanceof Error?e.message:"";
        setError(reason==="unsupported"?t.unsupported:reason==="model"||reason==="duration"?t.mismatch:t.invalid);
      }
    }catch{setError(t.failed);}
    finally{if(!business)notifyCreditsUpdated();lock.current=false;setBusy(null);}
  }
  async function save(){
    if(!draft||!catalog||lock.current||brief.trim()) return;
    lock.current=true;setBusy("save");setError("");
    try{
      const {name,graph}=compilePlan(JSON.stringify({name:draft.name,steps:draft.steps}),catalog,business);
      const path=business?"/business/workflows":"/canvas";
      const res=await fetch("/api"+path,{method:"POST",headers:jsonHeaders,body:JSON.stringify({name,graph}),signal:AbortSignal.timeout(30000)});
      const workflowId=(await res.json()).workflow?.id;
      if(!res.ok || !(business?/^[a-f0-9-]{36}$/i:/^[1-9]\d*$/).test(String(workflowId)))throw Error();
      router.push(path+"/"+workflowId);
    }catch{setError(t.saveError);lock.current=false;setBusy(null);}
  }
  return <section className={styles.agent} data-business={business} aria-labelledby={id} data-workflow-agent="">
    <div className={styles.compose}>
      <h2 id={id}>{t.title}</h2>
      {!draft && <div className={styles.samples}>{t.samples.map((sample,i)=>
        <button type="button" key={sample} disabled={!!busy||!catalog} onClick={()=>{setBrief(t.briefs[i]);setError("");editor.current?.focus();}}>{sample}</button>)}</div>}
      <textarea ref={editor} aria-labelledby={id} maxLength={2500} disabled={!!busy} rows={draft?4:2}
        value={brief} placeholder={draft?t.revision:t.placeholder} onChange={e=>{setBrief(e.target.value);setError("");}}/>
      <div className={styles.controls}>
        {model && <select value={model} disabled={!!busy} aria-label={t.model} onChange={e=>setSelected(e.target.value)}>
          {catalog?.text.map(m=><option key={m} value={m}>{modelLabel(m)}</option>)}</select>}
        <span>{!catalog?t.loading:!available?t.none:business?t.byok:t.cost.replace("{n}",String(cost))}</span>
        {!business && (catalog&&!available || error===t.stale) && <button type="button" onClick={refresh}>{t.retry}</button>}
        <button type="button" className={draft?styles.secondary:styles.primary} disabled={!available||!!busy||!brief.trim()||!!invalid} onClick={plan}>
          {busy==="plan"?t.busy:draft?t.replan:t.plan}
        </button>
      </div>
      {receipt && <p className={styles.receipt} role="status">{receipt}</p>}
      {(invalid||error) && <p className={styles.error} role="alert">{invalid||error}</p>}
    </div>
    {draft && <div ref={preview} tabIndex={-1} className={styles.preview}>
      <input aria-label={t.name} value={draft.name} maxLength={100} disabled={!!busy} onChange={e=>setDraft({...draft,name:e.target.value})}/>
      <ol>{draft.steps.map((step,i)=>{
        const node=draft.graph.nodes[i];
        return <li key={i}>
          <div className={styles.line}><b>{i+1}</b><strong>{t[step.kind]}</strong>
            {step.from && <span className={styles.from}>{t.from} {step.from}</span>}
            {step.model && <span>{modelLabel(step.model)}</span>}
            <span>{step.seconds?step.seconds+"s · "+step.ratio+" · "+node.data.resolution:String(node.data.size??"")}</span>
          </div>
          {step.kind==="source"?<p>{t.upload}</p>:<textarea rows={2} aria-label={t.edit+" "+(i+1)} maxLength={1200} value={step.prompt} disabled={!!busy}
            onChange={e=>setDraft({...draft,steps:draft.steps.map((s,j)=>j===i?{...s,prompt:e.target.value}:s)})}/>}
        </li>;
      })}</ol>
      <div className={styles.controls}><span>{brief.trim()?t.unplanned:t.note}</span>
        <button type="button" disabled={!!busy} onClick={()=>{setDraft(undefined);setBrief("");setError("");setReceipt("");}}>{t.reset}</button>
        <button type="button" className={styles.primary} onClick={save} disabled={!!busy||!!brief.trim()||!draft.name.trim()||!checkBrief(previous??"")||draft.steps.some(s=>s.kind!=="source"&&!s.prompt?.trim())}>{busy==="save"?t.saving:t.save}</button>
      </div>
      {error===t.saveError && <p className={styles.error}>{error}</p>}
    </div>}
  </section>;
}
