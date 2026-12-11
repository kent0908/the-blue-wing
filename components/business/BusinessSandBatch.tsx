"use client";
import { promptReviewCopy } from "@/lib/i18n/businessPromptReview";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale } from "@/lib/i18n/client";
import { sandBatchCopy } from "@/lib/i18n/sandBatch";
import { isBatchId, MAX_BATCH_PROMPTS, MAX_DRAFT_BYTES } from "@/lib/sandBatch";
import styles from "./Business.module.css";

const api = "/api/business/sand";
type Job = { id: string; status: "running" | "finished"; finishReason?: string; pause?: string; progress?: { succeeded: number; failed: number; pending: number } };
type Item = { custom_id: string; status: string; output?: { videoUrl?: string }; error?: { code?: string; message?: string } };

async function request(path: string, method = "GET", body?: object, signal?: AbortSignal) {
  const response = await fetch(path, { method, cache: "no-store", signal, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(response.status === 401 ? "invalid_key" : data.code ?? data.error?.code ?? String(response.status));
  return data;
}

// A lookup can refer to a provider batch much larger than the desk's own 50 clips.
async function previewManifest(response: Response): Promise<Item[] | null> {
  if (!response.ok || !response.body) throw new Error(String(response.status));
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 512_000) { await reader.cancel(); return null; }
      text += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
  const lines = (text + decoder.decode()).trim().split("\n").filter(Boolean);
  return lines.length > 100 ? null : lines.map(line => JSON.parse(line) as Item);
}

export default function BusinessSandBatch({ accountId }: { accountId: string }) {
  const locale = useLocale();
  const t = sandBatchCopy(locale);
  const storage = `tbw:sand:${accountId}`;
  const [configured, setConfigured] = useState(false), [key, setKey] = useState("");
  const [draft, setDraft] = useState(""), [recent, setRecent] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null), [lookup, setLookup] = useState("");
  const [items, setItems] = useState<Item[] | null>(null), [large, setLarge] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const lock = useRef(false);
  const count = draft.split(/\r?\n/).filter(line => line.trim()).length;
  useEffect(() => {
    const ctl = new AbortController();
    request(api, "GET", undefined, ctl.signal).then(data => {
      if (ctl.signal.aborted) return;
      setConfigured(data.configured);
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(storage) || "[]");
        if (Array.isArray(saved)) setRecent(saved.filter(isBatchId).slice(0, 20));
      } catch { /* History is optional. */ }
    }).catch(() => { if (!ctl.signal.aborted) setError("network"); });
    return () => ctl.abort();
  }, [storage]);

  const jobId = job?.id, running = job?.status === "running";
  useEffect(() => {
    if (!configured || !jobId || !running) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data: Job = await request(`${api}?id=${jobId}`, "GET", undefined, ctl.signal);
        if (!ctl.signal.aborted) setJob(current => current?.id === jobId ? data : current);
        if (data.status === "finished") return;
      } catch (err) { if (!ctl.signal.aborted) setError(err instanceof Error ? err.message : "network"); }
      if (!ctl.signal.aborted) timer = setTimeout(poll, 45_000);
    }
    timer = setTimeout(poll, 45_000);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [configured, jobId, running]);

  async function act(fn: () => Promise<void>, event?: FormEvent) {
    event?.preventDefault();
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await fn(); }
    catch (err) { setError(err instanceof Error ? err.message : "network"); }
    finally { lock.current = false; setBusy(false); }
  }
  function show(data: Job) {
    setJob(data); setLookup(data.id); setItems(null); setLarge(false);
    const ids = [data.id, ...recent.filter(id => id !== data.id)].slice(0, 20);
    setRecent(ids);
    try { localStorage.setItem(storage, JSON.stringify(ids)); } catch { /* The ID stays visible. */ }
  }
  async function submit() {
    const input = new TextEncoder().encode(draft);
    if (!count || count > MAX_BATCH_PROMPTS || input.length > MAX_DRAFT_BYTES || draft.split(/\r?\n/).some(line => [...line.trim()].length > 15_000)) throw new Error("invalid_batch");
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", input)), byte => byte.toString(16).padStart(2, "0")).join("");
    const receipt = `${storage}:attempt:${digest}`;
    const attempt = sessionStorage.getItem(receipt) || crypto.randomUUID();
    sessionStorage.setItem(receipt, attempt);
    try { show(await request(api, "POST", { draft, attempt })); }
    catch (err) {
      if (err instanceof Error && ["permission_denied", "invalid_key", "invalid_batch", "prompt_blocked", "rate_limit_exceeded"].includes(err.message)) throw err;
      throw new Error(`${err instanceof Error ? err.message : "network"} · ${t.retry}`);
    }
    sessionStorage.removeItem(receipt); setDraft("");
  }
  const message = error === "prompt_blocked" ? t.blocked : error === "invalid_key" ? t.keyError : error === "permission_denied" ? t.denied : error === "invalid_batch" ? t.invalid : error ? `${t.failed} · ${error}` : "";
  const resultUrl = `${api}?id=${job?.id}&result=1`;
  return <div className={styles.form}>
    <div className={styles.row}><a className={styles.small} href="https://platform.sand.ai/docs/api-keys/" target="_blank" rel="noreferrer">{t.keyLink} ↗</a><a className={styles.small} href="https://platform.sand.ai/docs/batches/" target="_blank" rel="noreferrer">{t.docs} ↗</a></div>
    {configured ? <div className={styles.row}><span className={styles.note}>{t.saved}</span><button className={styles.small} disabled={busy} onClick={() => void act(async () => { await request(api, "DELETE"); setConfigured(false); setJob(null); setItems(null); })}>{t.forget}</button></div> :
      <form className={styles.form} onSubmit={e => void act(async () => { await request(api, "PUT", { apiKey: key.trim() }); setKey(""); setConfigured(true); }, e)}>
        <label className={styles.field}>{t.label}<input type="password" autoComplete="new-password" required maxLength={384} spellCheck={false} value={key} onChange={e => setKey(e.target.value)} /></label>
        <div><button className={styles.button} disabled={busy || !key.trim()}>{t.save}</button></div>
      </form>}
    {message && <p role="alert" className={styles.warning}>{message}</p>}
    {configured && <><form className={styles.form} onSubmit={e => void act(submit, e)}>
      <p>{promptReviewCopy(locale).notice}</p>
      <label className={styles.field}>{t.prompts}<textarea required rows={6} value={draft} placeholder={t.example} onChange={e => setDraft(e.target.value)} /></label>
      <p className={styles.note}>{t.spec} · {count} / {MAX_BATCH_PROMPTS}</p><p className={styles.note}>{t.terms}</p>
      <div><button disabled={busy || !count} className={styles.button}>{t.submit} ({count})</button></div>
    </form>
    <form className={styles.form} onSubmit={e => void act(async () => show(await request(`${api}?id=${lookup}`)), e)}>
      <label className={styles.field}>{t.id}<input inputMode="numeric" value={lookup} maxLength={19} onChange={e => setLookup(e.target.value.trim())} /></label>
      <div><button disabled={busy || !isBatchId(lookup)} className={styles.small}>{t.find}</button></div>
    </form>
    {!!recent.length && <details><summary>{t.recent}</summary><div className={styles.row}>{recent.map(id => <button key={id} disabled={busy} className={styles.small} onClick={() => void act(async () => show(await request(`${api}?id=${id}`)))}>{id}</button>)}</div></details>}
    {job && <section className={styles.form}><h2 className={styles.heading}>{t.id} {job.id}</h2><p role="status">{job.pause === "insufficient_credits" ? t.paused : job.finishReason === "expired" ? t.expired : job.status === "finished" ? t.end : t.run}</p>
      {job.progress && <p>{t.success} {job.progress.succeeded} · {t.fail} {job.progress.failed} · {t.pending} {job.progress.pending}</p>}
      <div className={styles.row}><button className={styles.small} disabled={busy} onClick={() => void act(async () => { const list = await previewManifest(await fetch(resultUrl, { cache: "no-store" })); setItems(list); setLarge(list === null); })}>{t.check}</button><a className={styles.small} href={resultUrl} download>{t.results} ↓</a></div>
      {large && <p>{t.large}</p>}{items?.length === 0 && <p>{t.empty}</p>}
      {items?.map(item => <div key={item.custom_id} className={styles.row}><strong>{item.custom_id}</strong>
        {item.status === "succeeded" && item.output?.videoUrl?.startsWith("https://") ? <a className={styles.small} href={item.output.videoUrl} target="_blank" rel="noreferrer">{t.video} ↗</a> : <span>{item.error?.code ?? t.unknown} {item.error?.message}</span>}</div>)}
    </section>}</>}
  </div>;
}
