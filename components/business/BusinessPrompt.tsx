"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import { useLocale } from "@/lib/i18n/client";
import { businessMentionsCopy } from "@/lib/i18n/businessMentions";
import { WAN3_REFERENCE_VIDEO_MAX_BYTES, wan3ReferenceVideoExtension } from "@/lib/businessWan3";
import type { BusinessAsset } from "./types";
import type { BusinessAssetRecord } from "./BusinessAssets";
import { typedMention, tappedMention } from "@/lib/promptMention";
import { useMentionPosition } from "../useMentionPosition";
import styles from "./Business.module.css";
import picker from "./BusinessPrompt.module.css";

export interface MentionCandidate {
  key: string;
  name: string;
  type?: "image" | "video" | "audio";
  src?: string;
  fallbackSrc?: string;
  localId?: number;
  personalAsset?: BusinessAsset;
  asset?: BusinessAssetRecord;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  label: string;
  placeholder: string;
  note: string;
  assets: BusinessAsset[];
  mode: "none" | "local" | "image" | "seedance" | "native" | "native-with-personal";
  personalMaxBytes?: number;
  includeVideo?: boolean;
  problemKeys?: Set<string>;
  attached: MentionCandidate[];
  boundTags: () => string[];
  tagFor: (candidate: MentionCandidate) => string;
  selectedKeys?: ReadonlySet<string>;
  selectedProviderAssets?: BusinessAssetRecord[];
  onPick: (candidate: MentionCandidate) => string | null;
}

interface Upload {
  id: string;
  name: string;
  type: string;
  storageReady: boolean;
  status: string;
  asset?: BusinessAssetRecord;
}

interface Mention {
  start: number;
  end: number;
  query: string;
  from: "typing" | "button";
}

async function loadList<T>(url: string, key: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error("asset_list_unavailable");
  const body = await response.json();
  if (!Array.isArray(body[key])) throw new Error("invalid_asset_list");
  return body[key];
}

function listCandidates(
  mode: Props["mode"], local: BusinessAsset[], uploads: Upload[], reviewed: BusinessAssetRecord[],
  personalMaxBytes?: number, includeVideo?: boolean,
) {
  const candidates = new Map<string, MentionCandidate>();
  const activeProvider = new Map(reviewed.filter(asset => asset.status === "active").map(asset => [asset.id, asset]));

  if (mode !== "local") {
    for (const upload of uploads) {
      const approved = mode === "seedance" && upload.asset ? activeProvider.get(upload.asset.id) : undefined;
      if (upload.type !== "image" && !((includeVideo || approved) && (upload.type === "video" || upload.type === "audio"))) continue;
      if (!upload.storageReady && !approved) continue;
      const key = approved ? `provider:${approved.id}` : `business:${upload.id}`;
      const originalSrc = upload.storageReady && upload.type === "image" ? `/api/business/provider-assets/uploads/${encodeURIComponent(upload.id)}/preview` : undefined;
      if (candidates.has(key)) continue;
      candidates.set(key, {
        key, name: approved?.name ?? upload.name, type: upload.type === "video" || upload.type === "audio" ? upload.type : "image",
        src: approved?.type === "image" ? `/api/business/provider-assets/${encodeURIComponent(approved.id)}/preview` : originalSrc,
        fallbackSrc: approved ? originalSrc : undefined,
        asset: {
          ...(approved ?? { id: `upload:${upload.id}`, type: upload.type as "image" | "video" | "audio", name: upload.name, status: upload.status }),
          uploadId: upload.id, storageReady: upload.storageReady, registeredAssetId: upload.asset?.id,
        },
      });
    }
  }
  if (mode === "seedance") {
    for (const asset of activeProvider.values()) {
      const key = `provider:${asset.id}`;
      if (candidates.has(key)) continue;
      candidates.set(key, { key, name: asset.name, type: asset.type, asset,
        src: asset.type === "image" ? `/api/business/provider-assets/${encodeURIComponent(asset.id)}/preview` : undefined });
    }
  }
  if (mode !== "native") {
    for (const asset of local) {
      const video = includeVideo && !!wan3ReferenceVideoExtension(asset.contentType);
      const maxBytes = video ? WAN3_REFERENCE_VIDEO_MAX_BYTES : personalMaxBytes;
      if ((!video && !["image/png", "image/jpeg", "image/webp"].includes(asset.contentType ?? "image/png")) ||
        (maxBytes !== undefined && asset.size !== undefined && Number(asset.size) > maxBytes)) continue;
      const key = `local:${asset.id}`;
      candidates.set(key, { key, localId: asset.id, name: asset.name, type: video ? "video" : "image", src: video ? undefined : asset.src, personalAsset: asset });
    }
  }
  return [...candidates.values()];
}

function PictureIcon() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <circle cx="9" cy="9.5" r="1.5" />
    <path d="m4 17 4.5-4 3.5 3 3.5-5 4.5 6" />
  </svg>;
}

function Thumbnail({ src, fallbackSrc, type }: { src?: string; fallbackSrc?: string; type?: MentionCandidate["type"] }) {
  const [attempt, setAttempt] = useState(0);
  const image = attempt === 0 ? src : attempt === 1 ? fallbackSrc : undefined;
  return <span className={picker.thumbnail}>
    {image
      ? <Image key={image} src={image} alt="" width={48} height={48} unoptimized loading="lazy" onError={() => setAttempt(current => current + 1)} />
      : type === "video" || type === "audio" ? <span aria-hidden="true">{type === "video" ? "▶" : "♪"}</span> : <PictureIcon />}
  </span>;
}

export default function BusinessPrompt(props: Props) {
  const locale = useLocale();
  const t = businessMentionsCopy(locale, props.includeVideo || props.mode === "seedance");
  const id = useId();
  const listId = `${id}-list`;
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const [mention, setMention] = useState<Mention | null>(null);
  const [local, setLocal] = useState<BusinessAsset[] | null>(null);
  const [localVideos, setLocalVideos] = useState<BusinessAsset[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [reviewed, setReviewed] = useState<BusinessAssetRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selectionError, setSelectionError] = useState<"tooLong" | "limit" | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const { mode } = props;
  const opened = mention !== null && mode !== "none";
  const manual = mention?.from === "button";

  const browse = opened && (manual || props.attached.length === 0);
  const position = useMentionPosition(input, opened && !manual ? mention.start : undefined, props.value);
  useEffect(() => {
    if (!browse) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load<T>(url: string, key: string, apply: (values: T[]) => void) {
      try {
        const values = await loadList<T>(url, key, signal);
        if (!signal.aborted) apply(values);
      } catch {
        if (!signal.aborted) setError(true);
      }
    }
    const requests = [
      mode !== "native" && load<BusinessAsset>("/api/assets", "assets", setLocal),
      mode !== "native" && props.includeVideo && load<BusinessAsset>("/api/assets?media=wan-video", "assets", setLocalVideos),
      mode !== "local" && load<Upload>("/api/business/provider-assets/upload", "uploads", setUploads),
      mode === "seedance" && load<BusinessAssetRecord>("/api/business/provider-assets?status=active&pageSize=100", "assets", setReviewed),
    ];
    void Promise.all(requests).then(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [browse, mode, retry, props.includeVideo]);

  useEffect(() => {
    if (!opened) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !field.current?.contains(event.target)) setMention(null);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [opened]);

  useEffect(() => {
    if (opened && manual) search.current?.focus({ preventScroll: true });
  }, [opened, manual]);

  const query = mention?.query.trim().normalize("NFKC").toLocaleLowerCase(locale) ?? "";
  const images = local ?? props.assets;
  const providerAssets = [...(props.selectedProviderAssets ?? []), ...reviewed];
  const availableUploads = mode === "seedance" && loading ? [] : uploads;
  const library = browse ? listCandidates(mode, props.includeVideo ? [...images, ...localVideos] : images, availableUploads, providerAssets, props.personalMaxBytes, props.includeVideo) : [];
  const counts = { image: 0, video: 0, audio: 0 };
  const labels = new Map(props.attached.map(asset => {
    const type = asset.type ?? "image";
    return [asset.key, `${t[type]} ${++counts[type]}`];
  }));
  const candidates = [...props.attached, ...library.filter(item => !labels.has(item.key))];
  const matches = query ? candidates.filter(candidate => [candidate.name, labels.get(candidate.key) ?? ""].some(text =>
    text.normalize("NFKC").toLocaleLowerCase(locale).includes(query))) : candidates;
  const activeIndex = matches.findIndex(candidate => candidate.key === activeKey);
  const activeId = activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined;

  useEffect(() => {
    if (opened && activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [opened, activeId]);

  function updateMention(next: Mention | null) {
    if (next && (!opened || (next.from === "button" && !manual))) {
      setLoading(next.from === "button" || props.attached.length === 0);
      setError(false);
      setLocal(null);
      setUploads([]);
      setReviewed([]);
    }
    setMention(next);
    setActiveKey(null);
    setSelectionError(null);
  }

  function asTyped(range: ReturnType<typeof typedMention>): Mention | null {
    return range ? { ...range, from: "typing" } : null;
  }

  function track(value: string, caret: number) {
    if (mode !== "none") updateMention(asTyped(typedMention(value, caret)));
  }

  function close() {
    updateMention(null);
    input.current?.focus({ preventScroll: true });
  }

  function choose(candidate: MentionCandidate) {
    const start = input.current?.selectionStart ?? props.value.length;
    const range = mention ?? { start, end: input.current?.selectionEnd ?? start };
    const before = props.value.slice(0, range.start);
    const after = props.value.slice(range.end);
    const prefix = (manual || !mention) && /[\p{L}\p{N}_@＠-]$/u.test(before) ? " " : "";
    const hasGap = /^[ \t]/.test(after);
    const tagLength = props.tagFor(candidate).length;
    if (before.length + after.length + prefix.length + 1 + tagLength + Number(!hasGap) > props.maxLength) { setSelectionError("tooLong"); return; }
    const tag = props.onPick(candidate);
    if (!tag) { setSelectionError("limit"); return; }
    const insertion = `${prefix}@${tag}${hasGap ? "" : " "}`;
    flushSync(() => {
      props.onChange(before + insertion + after);
      updateMention(null);
    });
    const caret = before.length + insertion.length + (hasGap ? 1 : 0);
    input.current?.focus({ preventScroll: true });
    input.current?.setSelectionRange(caret, caret);
  }

  function handleNavigation(event: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) {
    if (!opened || event.nativeEvent.isComposing || composing.current) return;
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "Enter" && (event.currentTarget === search.current || (!event.shiftKey && matches.length > 0))) {
      event.preventDefault();
      const option = matches[Math.max(activeIndex, 0)];
      if (option && !event.shiftKey) choose(option);
      return;
    }
    if (!matches.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    const next = activeIndex < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1)
      : (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
    setActiveKey(matches[next].key);
  }

  return <div className={`${styles.field} ${picker.field}`} ref={field}
    onBlur={event => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) updateMention(null);
    }}
    onKeyDown={event => {
      if (opened && event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing && !composing.current) {
        event.preventDefault();
        close();
      }
    }}>
    <label htmlFor={id}>{props.label}</label>
    {mode !== "none" && props.attached.length > 0 && <div className={picker.strip} aria-label={t.quick} role="group">
      {props.attached.map(asset => <button key={asset.key} type="button" className={picker.tile} aria-invalid={props.problemKeys?.has(asset.key)||undefined} style={props.problemKeys?.has(asset.key)?{outline:"2px solid #ff8071",outlineOffset:"-2px"}:undefined}
        title={`${t.quick} · ${asset.name}`} aria-label={`${t.quick} · ${labels.get(asset.key)} · ${asset.name}`}
        onMouseDown={event => event.preventDefault()} onClick={() => choose(asset)}>
        <Thumbnail key={asset.src} src={asset.src} fallbackSrc={asset.fallbackSrc} type={asset.type} />
        <span>{props.problemKeys?.has(asset.key)?"⚠ ":""}{labels.get(asset.key)}</span>
      </button>)}
    </div>}
    <textarea id={id} ref={input} required value={props.value} maxLength={props.maxLength} placeholder={props.placeholder}
      aria-describedby={`${id}-note`} aria-autocomplete={mode === "none" ? undefined : "list"}
      aria-controls={opened ? listId : undefined} aria-activedescendant={opened ? activeId : undefined}
      onChange={event => {
        props.onChange(event.target.value);
        if (!composing.current) track(event.target.value, event.target.selectionStart);
      }}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={event => { composing.current = false; track(event.currentTarget.value, event.currentTarget.selectionStart); }}
      onClick={event => {
        const area = event.currentTarget;
        if (mode !== "none" && area.selectionStart === area.selectionEnd)
          updateMention(asTyped(tappedMention(props.value, area.selectionStart, props.boundTags())));
      }} onKeyDown={handleNavigation} onKeyUp={event => {
        if (mention && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) updateMention(null);
      }} />
    {mode !== "none" && <>
      <div className={picker.tools}>
        <button type="button" className={picker.trigger} aria-expanded={opened} aria-controls={opened ? listId : undefined} onClick={() => {
          if (opened && manual) { close(); return; }
          const start = input.current?.selectionStart ?? props.value.length;
          const end = input.current?.selectionEnd ?? start;
          const pending = opened && mention?.from === "typing" ? mention : { start, end, query: "" };
          updateMention({ ...pending, from: "button" });
        }}><span aria-hidden="true">@</span>{t.add}</button>
        <span className={picker.hint}>{props.attached.length ? t.quick : t.hint}</span>
      </div>
      {opened && <div className={`${picker.panel} ${manual ? "" : picker.popup}`} style={manual ? undefined : position}>
        {manual && <><div className={picker.header}>
          <strong>{t.list}</strong>
          <button type="button" className={picker.close} aria-label={t.close} onClick={close}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="m4 4 8 8m0-8-8 8" /></svg>
          </button>
        </div>
        <input type="text" ref={search} className={picker.search} role="combobox" inputMode="search" autoComplete="off" maxLength={120}
          aria-label={t.search} aria-expanded="true" aria-controls={listId} aria-autocomplete="list" aria-activedescendant={activeId}
          placeholder={t.search} value={mention.query} onChange={event => {
            const query = event.target.value;
            setMention(current => current ? { ...current, query } : null);
            setActiveKey(null);
            setSelectionError(null);
          }}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={handleNavigation} /></>}
        {loading && !matches.length && <p className={picker.notice} role="status">{t.loading}</p>}
        {error && <div className={picker.status}><span role="status">{t.error}</span><button type="button" onClick={() => {
          setLoading(true); setError(false); setRetry(value => value + 1);
        }}>{t.retry}</button></div>}
        <div id={listId} className={picker.list} role="listbox" aria-label={t.list} aria-busy={loading && !matches.length}>
          {matches.map((candidate, position) => <button type="button" role="option" tabIndex={-1}
            aria-selected={position === activeIndex} id={`${id}-option-${position}`} key={candidate.key}
            className={picker.option} onMouseDown={event => event.preventDefault()} onClick={() => choose(candidate)}>
            <Thumbnail key={`${candidate.src}|${candidate.fallbackSrc}`} src={candidate.src} fallbackSrc={candidate.fallbackSrc} type={candidate.type} />
            <span className={picker.identity}>
              <span className={picker.name} title={candidate.name}>{labels.get(candidate.key) ?? candidate.name}</span>
              <small>{labels.has(candidate.key) ? candidate.name : ""}{manual || !labels.has(candidate.key) ? <> {labels.has(candidate.key) ? "· " : ""}<span>{candidate.localId ? t.personal : candidate.key.startsWith("provider:") ? t.reviewed : t.business}</span></> : null}</small>
            </span>
            {props.selectedKeys?.has(candidate.key)
              ? <span className={picker.selected}><span aria-hidden="true">✓</span>{t.selected}</span>
              : <span className={picker.insert} aria-hidden="true">+</span>}
          </button>)}
        </div>
        {!loading && !matches.length && (!error || candidates.length > 0) &&
          <p className={picker.notice} role="status">{candidates.length ? t.noMatches : t.empty}</p>}
      </div>}
    </>}
    {selectionError && <p className={picker.notice} role="alert">{t[selectionError]}</p>}
    <span id={`${id}-note`} className={styles.note}>{props.value.length.toLocaleString()} / {props.maxLength.toLocaleString()} · {props.note}</span>
  </div>;
}
