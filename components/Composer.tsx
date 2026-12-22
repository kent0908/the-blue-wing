"use client";

import { flushSync } from "react-dom";
import { inputTokenBudget } from "@/lib/retailMeter";
import Link from "next/link";
import styles from "./Composer.module.css";
import { studioDesignCopy } from "@/lib/i18n/studioDesign";
import { uploadAsset } from "@/lib/uploadAsset";
import { useRouter, useSearchParams } from "next/navigation";
import GenerationModePanel from "./GenerationModePanel";
import SeedanceDraftPreview from "./SeedanceDraftPreview";
import FrameUploadCards from "./FrameUploadCards";
import { orderedFrameIds, type FrameSnapshot } from "@/lib/frameSlots";
import { getGenerationModes } from "@/lib/generationModes";
import { modelLabel } from "@/lib/modelLabel";
import { currentGeminiTextModel } from "@/lib/geminiTextModels";

import { useEffect, useMemo, useRef, useState } from "react";
import { tappedMention, typedMention, type PromptRange } from "@/lib/promptMention";
import { businessMentionsCopy } from "@/lib/i18n/businessMentions";
import { useMentionPosition } from "./useMentionPosition";
import Popover from "./Popover";
import SettingsPopover from "./SettingsPopover";
import {
  IconChevronDown,
  IconModel,
  IconVideo,
  IconImage,
  IconAudio,
  IconAvatar,
  IconExpand,
  IconCheck,
  IconPlus,
} from "./Icons";
import { DEFAULT_SETTINGS, MODE_LABELS, type GenSettings, type Mode, type ModelInfo } from "@/lib/types";
import { estimateCost, formatUSD, creditsFromRateCard, type RateCardEntry } from "@/lib/pricing";
import ImageParams from "./ImageParams";
import AdvancedParams from "./AdvancedParams";
import {
  IMAGE_MODELS,
  getImageModel,
  getImageModelForControls,
  defaultValues,
  buildImagePayload,
  supportsRefImages,
  MAX_REF_IMAGES,
  type ImageControlValues,
} from "@/lib/imageModels";
import { normalizeVideoResolution, maxRefsForVideoModel, supportsVideoRefInput, videoConstraintFor, videoResolutionsForModel } from "@/lib/videoModels";
import { getSeedanceCapability } from "@/lib/businessSeedance";
import { getKlingVideoModel } from "@/lib/klingVideo";
import { normalizeKlingSettings } from "@/lib/klingSettings";
import { normalizeMiniMaxSettings } from "@/lib/minimaxSettings";
import { klingCopy } from "@/lib/i18n/kling";
import { supportsImageWatermark, supportsVideoWatermark } from "@/lib/watermark";
import { AUDIO_MODELS } from "@/lib/audioModels";
import ModelFunctionMenu from "./ModelFunctionMenu";
import { hasPublicRate } from "@/lib/publicPicker";
import { modelFunctionSelection } from "@/lib/modelFunctionSelection";
import { useT, useTr, useLocale } from "@/lib/i18n/client";
import { DRAFT_COMPOSER_COPY } from "@/lib/i18n/draftComposer";
import { modeLabel } from "@/lib/i18n/dict";
import { k } from "@/lib/i18n/tr";

interface RefAsset {
  id: number;
  src: string;
  name: string;
}

/** @mention token for an asset name — no spaces/@'s so it has an unambiguous
 *  end boundary when typed inline in the prompt. */
function mentionTagFor(name: string): string {
  return name.replace(/\s+/g, "_").replace(/@/g, "") || "asset";
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// "多輪對話" (text mode) removed from the switcher — still a valid Mode value
// under the hood (語音生成 shares its "text" modality/chat-completions
// fallback — see modalityForMode below — and ResultItem.kind reuses "text"
// for audio results too), just no longer reachable from the UI.
const MODE_ITEMS: { id: Mode; label: string; icon: (p: { className?: string }) => React.ReactElement }[] = [
  { id: "image", label: k("智慧生圖"), icon: IconImage },
  { id: "video", label: k("智慧影片"), icon: IconVideo },
  { id: "audio", label: k("文字創作"), icon: IconAudio },
];

const PLACEHOLDER: Record<Mode, string> = {
  video: k("描述你想生成的影片畫面"),
  image: k("描述你想生成的圖片畫面"),
  text: k("輸入你的問題或指令"),
  audio: k("輸入你想撰寫、改寫或討論的內容"),
};

/** Credits shown on the submit pill — 1 credit ≈ US$0.005, matching the
 *  order of magnitude of a short 480p clip. Purely a display convention. */

export default function Composer({
  mode,
  onModeChange,
  onSubmit,
  busy,
  initialModel,
  initialPrompt,
  initialImgValues,
  initialSettings,
  initialRefs,
  initialVideoRef,
  workbench = false,
}: {
  mode: Mode;
  onModeChange: (m: Mode) => void;
  onSubmit: (args: {
    prompt: string;
    model: string;
    settings: GenSettings;
    imagePayload?: Record<string, unknown>;
    /** selected 素材 asset ids — video mode only (image mode folds these into imagePayload) */
    assetIds?: number[];
    generationMode?: string;
    providerAssetIds?: number[];
    /** model-specific passthrough — video mode only (e.g. { camera_fixed: true }) */
    extraBody?: Record<string, unknown>;
    /** a recorded 3D導演台 運鏡 clip's URL — video mode + Seedance 2.0/2.5 only */
    videoUrl?: string;
    draft?: boolean;
    clientRequestId?: string;
    expectedCredits?: number;
  }) => void;
  busy: boolean;
  /** model id from ?model= — pre-selects the model when it matches the mode */
  initialModel?: string;
  /** prompt from ?q= or a template preset */
  initialPrompt?: string;
  /** image param overrides from a template preset */
  initialImgValues?: ImageControlValues;
  initialSettings?: Partial<GenSettings>;
  /** reference images from a template preset (already cloned to the user) */
  initialRefs?: RefAsset[];
  /** a recorded 3D導演台 運鏡 clip handed off from /canvas/director3d — video mode only */
  initialVideoRef?: { url: string; name?: string };
  workbench?: boolean;
}) {
  const tr = useTr();
  const locale = useLocale();
  const design = studioDesignCopy(locale);
  const mentionCopy = businessMentionsCopy(locale);
  const t = useT();
  const modeRouter = useRouter();
  const modeParams = useSearchParams();
  const draftCopy = DRAFT_COMPOSER_COPY[useLocale()];
  const klingText = klingCopy(useLocale());
  const [draftChoice, setDraftChoice] = useState<boolean | null>(null);
  const draftConfirm = useRef<HTMLDialogElement>(null);
  const draftSubmission = useRef<{ clientRequestId: string; submitted: boolean } | null>(null);
  const [providerSelection,setProviderSelection] = useState<{model:string;operation:string;ids:number[]}>({model:"",operation:"",ids:[]});
  const [prompt, setPrompt] = useState(initialPrompt ?? "");
  const [settings, setSettings] = useState<GenSettings>({...DEFAULT_SETTINGS,...initialSettings});
  const [imageEdits, setImageEdits] = useState<{source:string;model:string|undefined;values:ImageControlValues}>({source:`${mode}:${initialModel ?? ""}`,model:initialModel,values:initialImgValues ?? {}});
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(true);
  const [rates, setRates] = useState<RateCardEntry[]>([]);
  const [loadingRates, setLoadingRates] = useState(true);
  const selectionSource = `${mode}:${initialModel ?? ""}`;
  const [selection, setSelection] = useState<{id:string;source:string}|null>(null);
  const model = selection?.source === selectionSource ? selection.id : "";
  const [isAdmin, setIsAdmin] = useState(false);
  // Long prompts expand automatically until the user explicitly chooses a size.
  const [manualExpand, setManualExpand] = useState<boolean | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const isExpanded = manualExpand ?? prompt.length > 200;

  /* ---- reference materials (image-to-image / Seedance multi-reference video) ---- */
  const [regularRefs, setRefs] = useState<RefAsset[]>(initialRefs ?? []);
  const [frameReset, setFrameReset] = useState(0);
  const [frameSelection, setFrameSelection] = useState<{ session: object; data: FrameSnapshot } | null>(null);
  // A recorded 3D導演台 運鏡 clip, handed off separately from image refs above —
  // Seedance's r2v mode takes it as its own input_references entry (type
  // "video"), not something that fits the @mention/image-strip UI. See
  // lib/videoModels.ts's supportsVideoRefInput for which models accept it.
  const [videoRef, setVideoRef] = useState<{ url: string; name?: string } | null>(initialVideoRef ?? null);
  const [refPicker, setRefPicker] = useState(false);
  const [library, setLibrary] = useState<RefAsset[] | null>(null);
  const [refUpload, setRefUpload] = useState<{ session: object; busy: boolean } | null>(null);
  const [refError, setRefError] = useState<string | null>(null);
  const refInputRef = useRef<HTMLInputElement>(null);

  /* ---- @mention: type "@" in the prompt to pick a reference asset inline ---- */
  const [mention, setMention] = useState<PromptRange | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  /* ---- advanced settings (verified real params only — see AdvancedParams.tsx) ---- */
  const [moderation, setModeration] = useState("auto");
  // Default off (no "AI generated" badge) — matches the behaviour before this
  // was made user-controllable. true = keep the provider's watermark.
  const [watermarkChoice, setWatermarkChoice] = useState<{model:string;source:string;enabled:boolean}|null>(null);

  const modalityForMode = mode === "video" ? "video" : mode === "image" ? "image" : "text";
  const available = useMemo(() => {
    const live = models.filter((m) => m.modality === modalityForMode && !/nsfw/i.test(m.id) && (m.modality !== "video" || videoResolutionsForModel(m.id).length > 0));
    // 語音生成 has no real audio modality on SIRAYA (see lib/audioModels.ts) —
    // it shares "text"'s ~80-model chat-completions list otherwise, which is
    // exactly the "太雜" the curation here fixes.
    // keep AUDIO_MODELS' own order (cheapest first) so its first entry is the
    // default pick, instead of whatever family /api/models happens to sort first
    if (mode === "audio") return AUDIO_MODELS.flatMap((id) => live.filter((m) => m.id === id));
    if (modalityForMode !== "image") return live;
    // Merge the curated image catalogue so links to a specific model resolve
    // even before /api/models has loaded (and so it's pickable in the dropdown).
    const curated: ModelInfo[] = IMAGE_MODELS.filter((m) => !/nsfw/i.test(m.id)).map((m) => ({
      id: m.id,
      ownedBy: m.family,
      created: null,
      modality: "image" as const,
    }));
    const curatedIds = new Set(curated.map((m) => m.id.toLowerCase()));
    return [...curated, ...live.filter((m) => !curatedIds.has(m.id.toLowerCase()))];
  }, [models, modalityForMode, mode]);

  // The user's explicit pick (via the model dropdown) wins once it's in the
  // current `available` list; otherwise fall back to `initialModel` (from
  // ?model=) or just the first available model. Derived during render
  // instead of an effect calling setModel — avoids a redundant extra render
  // each time `available` finishes loading (react-hooks/set-state-in-effect).
  const resolvedModel = useMemo(() => {
    if (model && available.some((m) => m.id === model)) return model;
    const preferredId = initialModel && modalityForMode === "text" ? currentGeminiTextModel(initialModel) : initialModel;
    const preferred = preferredId
      ? available.find((m) => m.id.toLowerCase() === preferredId.toLowerCase())
      : undefined;
    const defaultVideo = mode === "video" ? available.find(m => m.id === "SIRAYA-Seedance-2.0-mini") ?? available.find(m => /seedance/i.test(m.id) && !/nsfw/i.test(m.id)) : undefined;
    const defaultImage = mode === "image" ? available.find(m => m.id === "gpt-image-2.5-sunburst") ?? available.find(m => /^gpt-image-/i.test(m.id)) : undefined;
    return (preferred ?? defaultVideo ?? defaultImage ?? available[0])?.id ?? "";
  }, [model, available, initialModel, mode, modalityForMode]);

  const operations = mode === "image" || mode === "video" ? getGenerationModes(resolvedModel,mode) : [];
  const [layerSize,setLayerSize] = useState("2K");
  const [layerConfirm,setLayerConfirm] = useState(false);
  const requestedOperation = modeParams.get("operation");
  const operation = operations.find(o=>o.id===requestedOperation && o.enabled)?.id ?? operations.find(o=>o.enabled)?.id ?? "";
  const frameScope = `${mode}:${resolvedModel}:${operation}:${frameReset}`;
  const frameSession = useMemo(() => ({ scope: frameScope }), [frameScope]);
  const frameData: FrameSnapshot = frameSelection?.session === frameSession ? frameSelection.data : { slots: [null, null], uploading: [false, false] };
  const isFramePair = mode === "video" && operation === "first-last-frame";
  const refs = useMemo(() => isFramePair ? frameData.slots.filter((asset): asset is RefAsset => asset !== null) : regularRefs, [isFramePair, frameData.slots, regularRefs]);
  const refSession = useMemo(() => ({ scope: `${mode}:${resolvedModel}:${operation}:${frameReset}` }), [mode, resolvedModel, operation, frameReset]);
  const activeRefSession = useRef<object | null>(null);
  const refBusy = refUpload?.session === refSession && refUpload.busy;
  useEffect(() => { activeRefSession.current = refSession; return () => { if (activeRefSession.current === refSession) activeRefSession.current = null; }; }, [refSession]);
  // A repeated sidebar pick can target the current URL after the user changed
  // the dropdown. Treat that click as a fresh selection without clearing drafts.
  useEffect(() => {
    const selectFromSidebar = (event: Event) => {
      const detail = (event as CustomEvent<{ mode: Mode; model: string; operation?: string }>).detail;
      if (detail && detail.mode === mode && !/nsfw/i.test(detail.model)) {
        setSelection({ id: detail.model, source: `${detail.mode}:${detail.model}` });
        setRefs([]); setFrameReset(value => value + 1); setProviderSelection({model:"",operation:"",ids:[]});
        setVideoRef(null); setRefPicker(false); setLayerConfirm(false); activeRefSession.current = null; setRefUpload(null);
      }
    };
    window.addEventListener("bluewing:model-select", selectFromSidebar);
    return () => window.removeEventListener("bluewing:model-select", selectFromSidebar);
  }, [mode]);

  const providerIds = providerSelection.model === resolvedModel && providerSelection.operation === operation ? providerSelection.ids : [];
  const watermark = watermarkChoice?.model === resolvedModel && watermarkChoice.source === selectionSource ? watermarkChoice.enabled : false;
  const setWatermark = (enabled:boolean) => setWatermarkChoice({model:resolvedModel,source:selectionSource,enabled});
  const imgEdits = useMemo(() => imageEdits.source === selectionSource && (!imageEdits.model || imageEdits.model === resolvedModel) ? imageEdits.values : {}, [imageEdits, selectionSource, resolvedModel]);
  const setImgEdits = (values:ImageControlValues) => setImageEdits({source:selectionSource,model:resolvedModel,values});

  // Image mode: fixed MAX_REF_IMAGES cap, gated by the model's family.
  // This picker contains images only. Seedance's total material allowance
  // also includes video/audio, so its per-image cap must govern this control.
  const refCap = operation === "layer-separation" ? 1 : operation === "first-last-frame" ? 2 : operation === "image-to-video" ? 1 : mode === "video" ? getSeedanceCapability(resolvedModel)?.references.image ?? maxRefsForVideoModel(resolvedModel) : MAX_REF_IMAGES;

  const addRef = (a: RefAsset) =>
    setRefs((cur) => (cur.some((r) => r.id === a.id) || cur.length >= refCap ? cur : [...cur, a]));
  const toggleRef = (a: RefAsset) =>
    setRefs((cur) =>
      cur.some((r) => r.id === a.id)
        ? cur.filter((r) => r.id !== a.id)
        : cur.length >= refCap
          ? cur
          : [...cur, a]
    );

  const ensureLibrary = () => {
    if (library !== null) return;
    fetch("/api/assets")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((j: { assets: RefAsset[] }) => setLibrary(j.assets))
      .catch(() => setLibrary([]));
  };

  const openPicker = () => {
    setRefPicker(true);
    setRefError(null);
    ensureLibrary();
  };

  const uploadRef = async (files: FileList) => {
    setRefUpload({ session: refSession, busy: true });
    setRefError(null);
    try {
      for (const file of Array.from(files)) {
        if (activeRefSession.current !== refSession) break;
        let asset: RefAsset;
        try {
          asset = await uploadAsset(file);
        } catch (e) {
          if (activeRefSession.current === refSession) setRefError(e instanceof Error ? e.message : tr("上傳失敗"));
          continue;
        }
        if (activeRefSession.current !== refSession) break;
        setLibrary((cur) => (cur ? [asset, ...cur] : [asset]));
        addRef(asset);
      }
    } catch {
      if (activeRefSession.current === refSession) setRefError(tr("圖片上傳失敗，請檢查連線後重試。"));
    } finally {
      setRefUpload(previous => previous?.session === refSession ? { session: refSession, busy: false } : previous);
    }
  };

  useEffect(() => {
    let alive = true;
    const refreshRole = () => fetch("/api/auth/me", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive) setIsAdmin(j?.user?.role === "admin"); }).catch(() => { if (alive) setIsAdmin(false); });
    void refreshRole();
    window.addEventListener("focus", refreshRole);
    fetch("/api/models")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error?.message || tr("無法載入模型清單"));
        return j;
      })
      .then((j) => {
        if (!alive) return;
        setModels(j.models ?? []);
        setModelsError(null);
      })
      .catch((e) => alive && setModelsError(e.message))
      .finally(() => alive && setLoadingModels(false));
    fetch("/api/rates")
      .then((r) => (r.ok ? r.json() : { rates: [] }))
      .then((j) => alive && setRates(j.rates ?? []))
      .catch(() => {})
      .finally(() => alive && setLoadingRates(false));
    return () => {
      alive = false;
      window.removeEventListener("focus", refreshRole);
    };
  }, [tr]);

  const activeImageModel = modalityForMode === "image" ? getImageModelForControls(resolvedModel) : undefined;

  // Effective params = the model's defaults with the user's explicit edits on
  // top. Picking a different model clears imgEdits (see the model dropdown), so
  // switching models auto-resets the param set to that model's supported knobs.
  const imgValues = useMemo<ImageControlValues>(
    () => (activeImageModel ? { ...defaultValues(activeImageModel), ...imgEdits } : {}),
    [activeImageModel, imgEdits]
  );

  const draftEnabled = mode === "video" && resolvedModel === "SIRAYA-Seedance-2.5" && (draftChoice ?? modeParams.get("draft") === "1");
  const klingModel = mode === "video" && (resolvedModel === "kling-4.5-preview" || getKlingVideoModel(resolvedModel));
  const effectiveSettings = mode === "video" ? normalizeMiniMaxSettings(resolvedModel, normalizeKlingSettings(resolvedModel, { ...settings, ...(resolvedModel === "gemini-omni-1.1-flash-preview" && settings.aspectRatio !== "9:16" ? {aspectRatio: "16:9" as const} : {}), resolution: draftEnabled ? "480p" : normalizeVideoResolution(resolvedModel, settings.resolution), seconds: Math.max(videoConstraintFor(resolvedModel).minSeconds, Math.min(settings.seconds, videoConstraintFor(resolvedModel).maxSeconds)) })) : settings;
  const finalDraftCredits = creditsFromRateCard(rates, resolvedModel, { seconds: effectiveSettings.seconds, resolution: "1080p" });
  const previewDraftCredits = creditsFromRateCard(rates, resolvedModel, { seconds: effectiveSettings.seconds, resolution: "480p" });
  const imageCount = operation === "layer-separation" ? 17 : activeImageModel ? Number(imgValues.n ?? 1) : settings.imageCount;

  const cost = useMemo(
    () =>
      estimateCost({
        model: resolvedModel || "unknown",
        modality: modalityForMode,
        prompt,
        maxTokens: settings.maxTokens,
        imageCount,
        seconds: effectiveSettings.seconds,
        resolution: effectiveSettings.resolution,
      }),
    [resolvedModel, modalityForMode, prompt, settings, imageCount, effectiveSettings.seconds, effectiveSettings.resolution]
  );

  const credits =
    creditsFromRateCard(rates, resolvedModel, { imageCount, size: String(operation==="layer-separation"?layerSize:imgValues.size??settings.size), references:supportsRefImages(activeImageModel)||operation==="layer-separation"?refs.length:0, audio:effectiveSettings.generateAudio!==false,videoInput:!!videoRef&&supportsVideoRefInput(resolvedModel),inputBound:inputTokenBudget([{role:"user",content:prompt}]), seconds: effectiveSettings.seconds, maxTokens: settings.maxTokens, resolution: effectiveSettings.resolution });
  const modeRefsValid = (mode !== "video" || !getSeedanceCapability(resolvedModel) || refs.length <= refCap) && (operation === "layer-separation" ? refs.length===1 : operation === "first-last-frame" ? orderedFrameIds(frameData.slots) !== null && !frameData.uploading.some(Boolean) && !providerIds.length : operation === "image-to-video" ? refs.length === 1 && !providerIds.length : operation === "subject-reference" ? refs.length+providerIds.length>0 : true);
  const canSubmit = modeRefsValid && !refBusy && (operation === "layer-separation" || !!prompt.trim()) && (!klingModel || prompt.length <= 2500) && !!resolvedModel && !busy && credits !== null && (mode !== "video" || !!effectiveSettings.resolution);

  // Image mode: seedream/gemini models. Video mode: Seedance models only.
  // When neither applies, stale refs are simply ignored (submit + render both gate on this).
  const canUseRefs =
    (mode === "image" && supportsRefImages(activeImageModel)) || (mode === "video" && refCap > 0);

  // Reference-to-video (r2v) — verified live against SIRAYA-Seedance-2.5 on
  // 2026-09-06 (see lib/videoModels.ts). Only these two model versions are
  // confirmed to accept a video-type reference at all.
  const videoRefSupported = mode === "video" && supportsVideoRefInput(resolvedModel);

  // Only Seedream (image) / Seedance (video) are verified to accept the
  // `watermark` field — GPT Image 2 rejects it outright ("Unknown parameter:
  // 'watermark'") since it proxies straight to OpenAI's own API. Gate the
  // switch itself so users on unsupported models never hit that error.
  const watermarkSupported = mode === "image" ? supportsImageWatermark(resolvedModel) : mode === "video" && supportsVideoWatermark(resolvedModel);

  // @ is for TAGGING an already-added reference inline in the prompt — not
  // for browsing/adding from the asset library (that's what the 素材 button
  // is for). Real-world test: asked Seedream for "the shape from reference 1,
  // the colour from reference 2" with two very different images — it just
  // overlaid both images wholesale instead of following the per-image
  // instruction. So a specific image can't actually be bound to a specific
  // instruction through this API; the tag is a plain-text label for your own
  // writing, stripped before the request goes out (see submit()) — it does
  // NOT make the model treat that instruction as applying to that one image.
  const mentionPosition = useMentionPosition(taRef, mention?.start, prompt);
  const mentionMatches = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    return refs.filter((r, index) => r.name.toLowerCase().includes(q) || `${mentionCopy.image} ${index + 1}`.toLowerCase().includes(q));
  }, [mention, refs, mentionCopy.image]);

  /** Inserts "@AssetName" — tagging one of the already-added references —
   *  at the mention's position in the prompt. */
  const finishInsertion = (next: string, cursor: number) => {
    flushSync(() => { setPrompt(next); setMention(null); setMentionIndex(0); });
    taRef.current?.focus({ preventScroll: true });
    taRef.current?.setSelectionRange(cursor, cursor);
  };

  const pickMention = (a: RefAsset) => {
    const start = taRef.current?.selectionStart ?? prompt.length;
    const range = mention ?? { start, end: taRef.current?.selectionEnd ?? start };
    const tag = mentionTagFor(a.name);
    const before = prompt.slice(0, range.start);
    const after = prompt.slice(range.end);
    const gap = /^[ \t]/.test(after) ? "" : " ";
    const next = `${before}@${tag}${gap}${after}`;
    finishInsertion(next, before.length + tag.length + 2);
  };

  /** "全部標註" — insert a tag for every added reference at once. */
  const pickAllMentionMatches = () => {
    if (!mention || !mentionMatches.length) return;
    const tags = mentionMatches.map((a) => `@${mentionTagFor(a.name)}`).join(" ");
    const before = prompt.slice(0, mention.start);
    const after = prompt.slice(mention.end);
    const next = `${before}${tags} ${after}`;
    finishInsertion(next, before.length + tags.length + 1);
  };

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const pos = e.target.selectionStart ?? val.length;
    setPrompt(val);
    if (!canUseRefs) {
      if (mention) setMention(null);
      return;
    }
    if (e.nativeEvent instanceof InputEvent && e.nativeEvent.isComposing) { setMention(null); return; }
    setMention(typedMention(val, pos));
    setMentionIndex(0);
  };

  const selectModelFunction = (id:string, requested?:string) => {
    const next = modelFunctionSelection(modeParams.toString(), mode, id, requested);
    setMention(null);
    setSelection({id:next.model,source:`${mode}:${next.model}`});
    setImageEdits({source:`${mode}:${next.model}`,model:next.model,values:{}});
    setRefs([]); setFrameReset(value => value + 1); setProviderSelection({model:"",operation:"",ids:[]});
    setVideoRef(null); setRefPicker(false); setLayerConfirm(false); activeRefSession.current = null; setRefUpload(null);
    modeRouter.replace(next.href,{scroll:false});
  };

  const submit = (confirmed=false) => {
    if (!canSubmit) return;
    if (draftEnabled && !confirmed) {
      if (!draftConfirm.current?.open) {
        draftSubmission.current = { clientRequestId: crypto.randomUUID(), submitted: false };
        draftConfirm.current?.showModal();
      }
      return;
    }
    if (draftEnabled) {
      // A confirmation owns one UUID. Guard synchronously before React rerenders.
      if (!draftConfirm.current?.open || !draftSubmission.current || draftSubmission.current.submitted) return;
      draftSubmission.current.submitted = true;
    }
    draftConfirm.current?.close();
    if(operation==="layer-separation" && !confirmed){setLayerConfirm(true);return;}
    const assetIds = canUseRefs ? isFramePair ? orderedFrameIds(frameData.slots)! : refs.map((r) => r.id) : [];
    // The image itself already carries the reference — strip the "@Name" tag
    // out of the text so the model isn't fed a literal filename token.
    let finalPrompt = prompt.trim() || (operation==="layer-separation" ? "Decompose the main visual elements into independent layers." : "");
    if (canUseRefs) {
      for (const r of refs) {
        const tag = escapeRegExp(mentionTagFor(r.name));
        finalPrompt = finalPrompt.replace(new RegExp(`@${tag}(?=\\s|$)\\s*`, "g"), "").trim();
      }
    }
    const imagePayload = operation === "layer-separation" ? {model:resolvedModel,prompt:finalPrompt,assetIds:refs.map(r=>r.id),n:1,size:layerSize,layer_decomposition:true,output_format:"png",response_format:"url",watermark:false,confirmedMaxCredits:credits} : activeImageModel
      ? buildImagePayload(activeImageModel, finalPrompt, imgValues, assetIds, resolvedModel)
      : undefined;
    if (imagePayload && operation!=="layer-separation") {
      if (moderation !== "auto") imagePayload.moderation = moderation;
      if (watermarkSupported) imagePayload.watermark = watermark;
    }

    onSubmit({
      prompt: finalPrompt,
      model: resolvedModel,
      settings: effectiveSettings,
      imagePayload,
      assetIds: mode === "video" && canUseRefs && operation!=="text-to-video" ? assetIds : undefined,
      generationMode: mode === "video" ? operation || undefined : undefined,
      providerAssetIds: mode === "video" ? providerIds : undefined,
      extraBody: mode === "video" && watermarkSupported ? { watermark } : undefined,
      videoUrl: videoRefSupported && videoRef ? videoRef.url : undefined,
      ...(mode === "video" && credits !== null ? { expectedCredits: credits } : {}),
      ...(draftEnabled ? { draft: true, clientRequestId: draftSubmission.current!.clientRequestId } : {}),
    });
    setLayerConfirm(false);
    setProviderSelection({model:"",operation:"",ids:[]});
    setPrompt("");
    setManualExpand(null);
    setRefs([]);
    setFrameReset(value => value + 1);
    setRefPicker(false);
    setMention(null);
    setVideoRef(null);
  };

  return (
    // Bounded flex column. The app shell is h-dvh/overflow-hidden, so anything
    // taller than the space left under the top bar is simply CUT OFF with no
    // way to scroll to it — a long prompt auto-expands this composer and used
    // to push the generate button clean off a 667px-tall phone (reproduced
    // 2026-09-26: 649px composer on a 667px viewport, button unreachable).
    // The cap plus min-h-0/flex-1 on the textarea below makes the textarea
    // absorb the squeeze and scroll internally, keeping the controls visible.
    // Deliberately NO overflow on this element: every popover in the control
    // row opens upward out of its own box (see Popover.tsx) and an overflow
    // value here would clip them.
    <div
      className={[
        "flex max-h-[calc(100dvh-152px)] flex-col rounded-2xl border border-[#2a2a2a] bg-[#161616] transition-all",
        workbench ? styles.workbench : "",
      ].join(" ")}
    >
      {workbench && <h3 className={styles.heading}>{mode === "video" || mode === "image" ? design.prompt : design.textTitle}</h3>}
      {mode === "video" && resolvedModel === "SIRAYA-Seedance-2.5" && <SeedanceDraftPreview draftEnabled={draftEnabled} onDraftChange={setDraftChoice} draftCredits={previewDraftCredits} finalCredits={finalDraftCredits} />}
      <dialog ref={draftConfirm} aria-labelledby="draft-cost-title" className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-[#4a6159] bg-[#111b18] p-6 text-[#e1e9e5] shadow-2xl backdrop:bg-black/80" onClick={event => { if (event.target === event.currentTarget) draftConfirm.current?.close(); }}>
        <p className="text-[10px] tracking-[.22em] text-[#96b9ac]">SEEDANCE 2.5 · DRAFT</p>
        <h2 id="draft-cost-title" className="mt-4 font-serif text-2xl [text-wrap:balance]">{draftCopy.confirmTitle}</h2>
        <p className="mt-4 text-sm leading-7 text-[#b8cac2]">{draftCopy.confirmLead}</p>
        <dl className="my-5 space-y-3 border-y border-[#3b4943] py-5 text-sm"><div className="flex items-center justify-between gap-4"><dt className="min-w-0">{draftCopy.draftCost}</dt><dd className="shrink-0 text-lg" style={{ textWrap: "nowrap" }}>{credits} {draftCopy.unit}</dd></div><div className="flex items-center justify-between gap-4 text-[#a9bbb3]"><dt className="min-w-0">{draftCopy.finalCost}</dt><dd className="shrink-0" style={{ textWrap: "nowrap" }}>{finalDraftCredits} {draftCopy.unit}</dd></div></dl>
        <p className="text-xs leading-6 text-[#9aaea5]">{draftCopy.rule}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" onClick={() => draftConfirm.current?.close()} className="rounded-full border border-[#4a6159] px-4 py-3 text-xs">{draftCopy.cancel}</button><button type="button" disabled={!canSubmit} onClick={() => submit(true)} className="rounded-full bg-[#b9dacb] px-5 py-3 text-xs text-[#15201b] disabled:opacity-40">{draftCopy.confirm}</button></div>
      </dialog>
      {operation==="layer-separation" && <div className="shrink-0 px-4 py-3 text-xs text-[#b2c8c0]"><p>{tr("限一張 PNG／JPEG。提示詞可留空，自動分離底圖與最多 16 個透明圖層。")}</p><label className="mt-2 block">{tr("輸出解析度")} <select aria-label={tr("圖層解析度")} value={layerSize} onChange={e=>setLayerSize(e.target.value)} className="ml-2 rounded bg-[#252525] p-2">{["auto","1K","1.5K","2K"].map(v=><option key={v} value={v}>{v}</option>)}</select></label><Link href="/layers" className="mt-2 inline-block underline">{tr("查看圖層紀錄")}</Link></div>}
      {layerConfirm && operation==="layer-separation" && <div role="dialog" aria-label={tr("確認圖層分離費用")} className="mx-4 my-3 shrink-0 rounded-xl border border-[#5ea994] bg-[#122c24] p-4"><p>{tr("最高預扣")} {credits} {tr("點（底圖與最多 16 個圖層）。每張")} {credits === null ? "—" : credits / 17} {tr("點，完成後按實際輸出張數結算，多退少不補；生成失敗退回。")}</p><div className="mt-3 flex gap-4"><button type="button" disabled={!canSubmit} onClick={()=>submit(true)}>{tr("確認預扣並分離")}</button><button type="button" onClick={()=>setLayerConfirm(false)}>{tr("取消")}</button></div></div>}
      {isFramePair && <div className="shrink-0"><FrameUploadCards key={frameScope} disabled={busy} onChange={data => setFrameSelection({ session: frameSession, data })} /></div>}
      <div data-composer-body className="relative flex min-h-0 flex-auto flex-col gap-3 px-4 pt-4">
        {canUseRefs && !isFramePair && (
          <div className="relative flex w-full min-w-0 shrink-0 flex-wrap items-start gap-3 pb-1">
            {refs.map((r, index) => (
              <div key={r.id} className="relative h-[82px] w-[82px] overflow-hidden rounded-lg border border-[#454545]">
                <button type="button" className="relative h-full w-full" aria-label={`${mentionCopy.quick} · ${mentionCopy.image} ${index + 1} · ${r.name}`}
                  onMouseDown={event => event.preventDefault()} onClick={() => pickMention(r)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- authenticated proxy stream */}
                  <img src={r.src} alt="" className="h-full w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-black/70 py-1 text-[11px] text-white">{mentionCopy.image} {index + 1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefs((cur) => cur.filter((x) => x.id !== r.id))}
                  className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-black/70 text-[10px] text-white hover:bg-black"
                  aria-label={tr("移除素材")}
                >
                  ×
                </button>
              </div>
            ))}

            {refs.length < refCap && (
              <button
                type="button"
                onClick={() => (refPicker ? setRefPicker(false) : openPicker())}
                className="group grid h-[82px] w-[106px] shrink-0 place-items-center rounded-lg border border-dashed border-[#505967] bg-[#22262b] px-2 py-2 text-[#d2d2d2] hover:border-[#8ab8ed] focus-visible:outline-[#8ab8ed]"
              >
                <IconPlus className="h-4 w-4" />
                <span className="text-[11px]">{tr("加入參考素材")}</span>
                <span className="text-[9px] text-[#949494]">{tr("上傳 / 素材庫")}</span>
              </button>
            )}

            {refPicker && (
              <div className={workbench ? "bw-menu relative z-40 w-full basis-full p-3" : "bw-menu absolute bottom-[calc(100%+8px)] left-0 z-40 w-[320px] max-w-[calc(100vw-64px)] p-3"}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-white">{tr("參考素材（最多")} {refCap} {tr("個）")}</span>
                  <button type="button" onClick={() => setRefPicker(false)} className="text-[11px] text-[#8a8a8a] hover:text-white">{tr("關閉")}</button>
                </div>

                <button
                  type="button"
                  onClick={() => refInputRef.current?.click()}
                  disabled={refBusy}
                  className="mt-2 w-full rounded-lg border border-dashed border-[#3a3a3a] bg-[#1c1c1c] py-2 text-[12px] text-[#c9c9c9] hover:border-[#555] disabled:opacity-50"
                >
                  {refBusy ? tr("上傳中…") : tr("上傳圖片")}
                </button>
                <input
                  ref={refInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) uploadRef(e.target.files);
                    e.target.value = "";
                  }}
                />

                {refError && <p className="mt-2 text-[11px] text-[#ff9b9b]">{tr(refError)}</p>}

                <p className="mt-2 text-[10.5px] text-[#6d6d6d]">
                  {tr("小技巧：素材加進來之後，在下面輸入框打")} <span className="text-[#9a9a9a]">@</span> {tr("可以標記你這句話說的是哪一張")}
                </p>

                <div className="mt-2 text-[11px] text-[#8a8a8a]">{tr("從資產庫選")}</div>
                <div className="mt-1 grid max-h-[180px] grid-cols-4 gap-1.5 overflow-y-auto">
                  {library === null && <span className="col-span-4 py-3 text-center text-[11px] text-[#6d6d6d]">{tr("載入中…")}</span>}
                  {library?.length === 0 && <span className="col-span-4 py-3 text-center text-[11px] text-[#6d6d6d]">{tr("資產庫還沒有圖片")}</span>}
                  {library?.map((a) => {
                    const on = refs.some((r) => r.id === a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        title={tr(a.name)}
                        onClick={() => toggleRef(a)}
                        className={`relative aspect-square overflow-hidden rounded-md border ${on ? "border-[#7ff0cd]" : "border-[#2a2a2a] hover:border-[#4a4a4a]"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- authenticated proxy stream */}
                        <img src={a.src} alt={tr(a.name)} className="h-full w-full object-cover" />
                        {on && <span className="absolute inset-0 grid place-items-center bg-black/40 text-[11px] text-[#7ff0cd]">✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="relative flex min-h-0 flex-auto gap-3">
        {videoRef && mode === "video" && (
          <div className="relative flex h-[74px] w-[74px] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-[#2f2f2f] bg-[#1c1c1c] px-1 text-center">
            <span className="text-lg leading-none">🎬</span>
            <span className="text-[9.5px] leading-tight text-[#9a9a9a]">
              {videoRefSupported ? tr("運鏡影片") : tr("目前模型不支援")}
            </span>
            <button
              type="button"
              onClick={() => setVideoRef(null)}
              className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-black/70 text-[10px] text-white hover:bg-black"
              aria-label={tr("移除運鏡影片參考")}
            >
              ×
            </button>
          </div>
        )}

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMention(null);
        }}>
          <textarea
            aria-label={mode === "video" || mode === "image" ? design.prompt : design.textTitle}
            ref={taRef}
            value={prompt}
            maxLength={klingModel ? 2500 : undefined}
            onChange={handlePromptChange}
            onClick={event => {
              const area = event.currentTarget;
              if (canUseRefs && area.selectionStart === area.selectionEnd) {
                setMention(tappedMention(prompt, area.selectionStart, refs.map(asset => mentionTagFor(asset.name))));
                setMentionIndex(0);
              }
            }}
            onCompositionEnd={event => {
              if (canUseRefs) { setMention(typedMention(event.currentTarget.value, event.currentTarget.selectionStart)); setMentionIndex(0); }
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
              if (mention && e.key === "Escape") {
                e.preventDefault();
                setMention(null);
                return;
              }
              if (mention && mentionMatches.length) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setMentionIndex((i) => (i + 1) % mentionMatches.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setMentionIndex((i) => (i - 1 + mentionMatches.length) % mentionMatches.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  pickMention(mentionMatches[mentionIndex]);
                  return;
                }
                if (e.key === "a" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  pickAllMentionMatches();
                  return;
                }
              }
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
            }}
            onKeyUp={event => {
              if (mention && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) setMention(null);
            }}
            placeholder={canUseRefs && refs.length > 0 ? tr("{p}（可打 @ 標記素材）", { p: tr(PLACEHOLDER[mode]) }) : tr(PLACEHOLDER[mode])}
            rows={isExpanded ? 8 : 3}
            className={`w-full resize-none bg-transparent pr-8 text-[14px] leading-relaxed text-white placeholder:text-[#6d6d6d] focus:outline-none ${isExpanded ? "min-h-[60px] flex-auto" : ""}`}
            // A flat 320px was the original "expanded" cap — nowhere near
            // enough for a genuinely long multi-scene prompt (a real one hit
            // ~1500+ characters), so scrolling that tiny a window through a
            // wall of text to find the top again felt broken even though it
            // was technically scrollable. Scaling with the viewport instead
            // gives real room on real screens while still guaranteeing the
            // submit button below it never gets pushed off-screen.
            style={{ maxHeight: isExpanded ? "55vh" : 92, overflowY: "auto" }}
          />
          {klingModel && prompt.length > 2500 ? <p role="alert" className="mt-2 text-xs leading-5 text-[#f0b7a2]">{klingText.promptLimit}</p> : null}

          {mention && (
            <div style={mentionPosition} className="bw-menu absolute z-40 w-[280px] max-w-full overflow-y-auto overscroll-contain p-1.5">
              <div className="sticky top-0 z-10 -m-1.5 mb-1 flex items-center justify-between bg-[#1a1a1a] px-2.5 py-1.5">
                <span className="text-[11px] text-[#8a8a8a]">{tr("標記已加入的素材")}</span>
                <div className="flex items-center gap-2">
                  {mentionMatches.length > 1 && (
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={pickAllMentionMatches} className="text-[11px] text-[#7ff0cd] hover:underline">
                      {tr("全部標註")}
                    </button>
                  )}
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setMention(null)} className="text-[11px] text-[#8a8a8a] hover:text-white">
                    {tr("關閉")}
                  </button>
                </div>
              </div>
              {refs.length === 0 && (
                <div className="px-3 py-3 text-[12px] leading-relaxed text-[#6d6d6d]">
                  {tr("還沒有加入素材 — 先點左邊的「素材」按鈕選取，再用 @ 標記你要在這句話裡指的是哪一張")}
                </div>
              )}
              {refs.length > 0 && mentionMatches.length === 0 && (
                <div className="px-3 py-3 text-[12px] text-[#6d6d6d]">{tr("找不到符合的素材")}</div>
              )}
              {mentionMatches.map((a, i) => (
                <button
                  key={a.id}
                  type="button"
                  // avoid the textarea's onBlur firing before the click registers
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickMention(a)}
                  className={`bw-menu-item min-h-11 ${i === mentionIndex ? "bg-[#242424]" : ""}`}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-md bg-[#242424]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- authenticated proxy stream */}
                    <img src={a.src} alt="" className="h-full w-full object-cover" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">{mentionCopy.image} {refs.indexOf(a) + 1} · {a.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        </div>

        <button
          type="button"
          onClick={() => setManualExpand(!isExpanded)}
          aria-label={isExpanded ? tr("收合") : tr("展開")}
          className="absolute right-4 top-4 text-[#7a7a7a] transition-colors hover:text-white"
        >
          <IconExpand className="h-4 w-4" />
        </button>
      </div>

      <div data-composer-controls className="flex shrink-0 flex-wrap items-center gap-2 px-3 pb-3 pt-3">
        {/* mode */}
        <Popover
          widthClass="w-[164px]"
          trigger={(open) => {
            const Icon = MODE_ITEMS.find((m) => m.id === mode)?.icon ?? IconVideo;
            return (
              <>
                <Icon className="h-[15px] w-[15px]" />
                {tr(MODE_LABELS[mode])}
                <IconChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
              </>
            );
          }}
        >
          {(close) => (
            <>
              {MODE_ITEMS.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className="bw-menu-item"
                    onClick={() => {
                      onModeChange(m.id);
                      close();
                    }}
                  >
                    <Icon className="h-[15px] w-[15px]" />
                    <span className="flex-1">{tr(m.label)}</span>
                    {m.id === mode && <IconCheck className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
              <button type="button" className="bw-menu-item" onClick={close}>
                <IconAvatar className="h-[15px] w-[15px]" />
                <span className="flex-1 text-[#6d6d6d]">{tr("數位人（即將推出）")}</span>
              </button>
            </>
          )}
        </Popover>

        {/* Models and their functions share one bounded two-level menu. */}
        <Popover label={tr("選擇模型與功能")} widthClass="w-[560px]" triggerClassName="max-w-[calc(100vw-84px)]" trigger={(open) => (
          <>
            <IconModel className="h-[15px] w-[15px] shrink-0" />
            <span className="min-w-0 max-w-[155px] truncate">{loadingModels ? tr("載入模型…") : resolvedModel ? modelLabel(available.find((m) => m.id === resolvedModel)?.displayName ?? getImageModel(resolvedModel)?.name ?? resolvedModel) : tr("無可用模型")}</span>
            {operations.find(item=>item.id===operation)?.label && <span className="min-w-0 max-w-[96px] truncate border-l border-white/15 pl-2 text-[11px] text-[#a8a8a8]">{modeLabel(t, operation, operations.find(item=>item.id===operation)!.label)}</span>}
            <IconChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          </>
        )}>
          {(close) => <ModelFunctionMenu models={available.map(m => ({...m, disabled: !loadingRates && !hasPublicRate(rates, m.id, m.modality)}))} mode={mode} selectedModel={resolvedModel} selectedOperation={operation} loading={loadingModels} error={modelsError} onSelect={(id,operation)=>{selectModelFunction(id,operation);close();}} />}
        </Popover>
        {(mode==="image"||mode==="video") && <GenerationModePanel key={`${mode}:${resolvedModel}:${operation}`} model={resolvedModel} kind={mode} operation={operation} selected={providerIds} onSelected={ids=>setProviderSelection({model:resolvedModel,operation,ids})} />}

        {/* generation settings — model-aware for catalogued image models */}
        {operation==="layer-separation" ? null : activeImageModel ? (
          <ImageParams model={activeImageModel} values={imgValues} onChange={setImgEdits} />
        ) : (
          <SettingsPopover mode={mode} modelId={resolvedModel} settings={effectiveSettings} onChange={setSettings} draft={draftEnabled} />
        )}

        <AdvancedParams
          mode={mode}
          moderation={moderation}
          onModerationChange={setModeration}
          watermark={watermark}
          onWatermarkChange={setWatermark}
          watermarkSupported={watermarkSupported}
        />

        <div data-composer-submit className="ml-auto flex items-center gap-3">
          {isAdmin && <span data-testid="admin-provider-estimate" className="hidden text-[11.5px] text-[#6d6d6d] sm:inline" title={tr("服務商成本預估，僅管理員可見；站內扣點依既定費率")}>
            {tr("預估")} {formatUSD(cost)}
          </span>}
          <button
            type="button"
            onClick={()=>submit()}
            disabled={!canSubmit}
            className={[
              "flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium transition-all",
              canSubmit
                ? "bg-[#edf0f3] text-[#15191e] hover:brightness-105"
                : "cursor-not-allowed bg-[#2a2a2a] text-[#6d6d6d]",
            ].join(" ")}
          >
            {busy ? tr("生成中…") : loadingRates || loadingModels ? design.loadingPrice : credits === null ? tr("費率未設定") : `${mode === "video" ? design.generateVideo : mode === "image" ? design.generateImage : design.generateText} · ${tr("{prefix}{n} 點", { prefix:tr("最高 "), n: credits })}`}
          </button>
        </div>
      </div>
    </div>
  );
}
