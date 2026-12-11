"use client";
import { useState } from "react";
import { useLocale } from "@/lib/i18n/client";
import { businessCopy, businessError } from "@/lib/i18n/business";
import { promptReviewCopy } from "@/lib/i18n/businessPromptReview";
import styles from "./Business.module.css";

type Row = { id:string; origin:string; source:string; model:string|null; email:string; company_name:string; status:string;
  created_at:string; reason:string|null; risk_category:string|null; request_id:string|null; receipt:string|null; task:string|null; receipts:string[] };
type Filter = { account:string; request:string; risks:boolean; offset:number };
type Original = {id:string; prompt:string|null; negative:string|null};
async function query(body: object) {
  const response = await fetch("/api/admin/business/prompt-review",{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  if (!response.ok) throw new Error("review_unavailable");
  return response.json();
}
export default function BusinessPromptReview() {
  const locale = useLocale(), t = promptReviewCopy(locale);
  const [account,setAccount] = useState(""), [request,setRequest] = useState(""), [risks,setRisks] = useState(false);
  const [page,setPage] = useState<{records:Row[];more:boolean;allowed:boolean;filter:Filter}|null>(null);
  const [original,setOriginal] = useState<Original|null>(null), [purpose,setPurpose] = useState("incident");
  const [busy,setBusy] = useState(false), [failed,setFailed] = useState(false);
  async function search(filter: Filter) {
    setBusy(true); setFailed(false); setPage(null); setOriginal(null);
    try { setPage({...await query({action:"search",...filter}),filter}); } catch {setFailed(true);} finally {setBusy(false);}
  }
  async function reveal(row: Row) {
    setOriginal(null); setFailed(false);
    if (original?.id === row.id) return;
    setBusy(true);
    try {setOriginal({...await query({action:"original",id:row.id,origin:row.origin,purpose}),id:row.id});}
    catch {setFailed(true);} finally {setBusy(false);}
  }
  const statuses: Record<string,string> = {blocked:t.blocked,accepted:t.accepted,completed:t.completed,failed:t.failed,unknown:t.unknown,submitted:t.pending,submitting:t.pending};
  const reasons: Record<string,string> = {minors:t.minors,drugs:t.drugs,credential_in_prompt:t.credential};
  return <section className={styles.panel} aria-label={t.title}>
    <h2>{t.title}</h2>
    <form className={styles.toolbar} onSubmit={e=>{e.preventDefault();if (!busy) void search({account,request,risks,offset:0});}}>
      <label className={styles.field}>{t.account}<input type="search" maxLength={254} value={account} onChange={e=>setAccount(e.target.value)}/></label>
      <label className={styles.field}>{t.request}<input type="search" maxLength={1024} value={request} onChange={e=>setRequest(e.target.value)}/></label>
      <label className={styles.checkbox}><input type="checkbox" checked={risks} onChange={e=>setRisks(e.target.checked)}/>{t.risks}</label>
      <button className={styles.button} disabled={busy}>{t.search}</button>
    </form>
    {busy && <p role="status">{t.busy}</p>}{failed && <p role="alert">{t.unavailable}</p>}
    {page && <>
      {!page.records.length ? <p role="status">{t.empty}</p> : page.allowed ?
        <label className={styles.field}>{t.purpose}<select value={purpose} onChange={e=>setPurpose(e.target.value)}><option value="incident">{t.incident}</option><option value="support">{t.support}</option></select></label>
        : <p className={styles.note}>{t.denied}</p>}
      {page.records.map(row=><article key={row.origin+row.id} className={styles.application} style={{overflowWrap:"anywhere"}}>
        <div><h3>{row.company_name} · {row.email}</h3><p>{new Date(row.created_at).toLocaleString(locale)} · {row.source.toUpperCase()} · {row.model} · {statuses[row.status] ?? row.status}</p>
        {row.risk_category && <p>{reasons[row.risk_category]}</p>}
        {row.reason && <p>{reasons[row.reason] ?? businessError(businessCopy(locale),row.reason)} <code>{row.reason}</code></p>}
        <p>{t.record} <code>{row.id}</code></p>
        {Array.from(new Set([row.request_id,row.receipt,...row.receipts,row.task].filter(Boolean))).map(id=><p key={id}><code>{id}</code></p>)}
        {original?.id === row.id && <div role="region" aria-label={t.open} style={{whiteSpace:"pre-wrap"}}>{original.prompt ?? t.withheld}
          {original.negative && <p><strong>{t.negative}</strong><br/>{original.negative}</p>}</div>}</div>
        {page.allowed && <div><button type="button" disabled={busy} className={styles.small} onClick={()=>void reveal(row)}>{original?.id === row.id ? t.close : t.open}</button></div>}
      </article>)}
      {(page.more || page.filter.offset > 0) && <div className={styles.row}>
        <button className={styles.small} disabled={busy || page.filter.offset===0} onClick={()=>void search({...page.filter,offset:page.filter.offset-40})}>{t.prev}</button>
        <button className={styles.small} disabled={busy || !page.more} onClick={()=>void search({...page.filter,offset:page.filter.offset+40})}>{t.next}</button></div>}
    </>}
  </section>;
}
