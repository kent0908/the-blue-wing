"use client";

import Popover from "./Popover";
import { videoResolutionsForModel, normalizeVideoResolution, isWanVideo } from "@/lib/videoModels";
import { IconRatio, IconReset } from "./Icons";
import {
  ASPECT_RATIOS,
  DEFAULT_SETTINGS,
  type GenSettings,
  type Mode,
} from "@/lib/types";
import { videoConstraintFor } from "@/lib/videoModels";
import { getKlingVideoModel } from "@/lib/klingVideo";
import { normalizeKlingSettings } from "@/lib/klingSettings";
import { getMiniMaxVideoModel } from "@/lib/minimaxVideo";
import { normalizeMiniMaxSettings } from "@/lib/minimaxSettings";
import { klingCopy } from "@/lib/i18n/kling";
import { sizeOptionsFor } from "@/lib/imageModels";
import { useLocale, useTr } from "@/lib/i18n/client";

function Choice({
  value,
  active,
  onClick,
  icon,
}: {
  value: string;
  active: boolean;
  onClick: () => void;
  icon?: boolean;
}) {
  const tr = useTr();
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "flex h-9 items-center justify-center gap-1.5 rounded-lg text-[13px] transition-colors",
        active
          ? "bg-[#2b2b2b] text-white ring-1 ring-[#4a4a4a]"
          : "bg-[#232323] text-[#c9c9c9] hover:bg-[#2b2b2b]",
      ].join(" ")}
    >
      {icon && <IconRatio className="h-[15px] w-[15px]" />}
      {value === "auto" ? tr("自動匹配") : value}
    </button>
  );
}

export default function SettingsPopover({
  mode,
  modelId,
  settings,
  onChange,
  model,
  draft = false,
}: {
  mode: Mode;
  modelId?: string | null;
  settings: GenSettings;
  onChange: (s: GenSettings) => void;
  /** currently selected model id — looks up which resolutions/duration (video, lib/videoModels.ts) or sizes (image, lib/imageModels.ts) it actually supports, instead of one flat list shared by every model. */
  model?: string;
  draft?: boolean;
}) {
  const tr = useTr();
  const klingText = klingCopy(useLocale());
  const set = (patch: Partial<GenSettings>) => onChange({ ...settings, ...patch });
  const selectedModel = modelId ?? model;
  const fixedAudio = selectedModel === "kling-4.5-preview" || selectedModel === "gemini-omni-1.1-flash-preview";
  const kling = mode === "video" ? getKlingVideoModel(selectedModel) : undefined;
  const minimax = mode === "video" ? getMiniMaxVideoModel(selectedModel) : undefined;
  const videoConstraint = mode === "video" ? videoConstraintFor(selectedModel) : null;
  const imageSizeOptions = mode === "image" ? sizeOptionsFor(selectedModel) : null;

  const summary =
    mode === "video"
      ? [settings.aspectRatio === "auto" ? tr("自動匹配") : settings.aspectRatio, settings.resolution, `${settings.seconds}s`]
      : mode === "image"
        ? [settings.aspectRatio === "auto" ? tr("自動匹配") : settings.aspectRatio, settings.size, `×${settings.imageCount}`]
        : [tr("最多 {n} tokens", { n: settings.maxTokens })];

  return (
    <Popover
      widthClass="w-[348px]"
      trigger={() => (
        <span className="flex items-center gap-2">
          <IconRatio className="h-[15px] w-[15px]" />
          {summary.map((t, i) => (
            <span key={t + i} className="flex items-center gap-2">
              {i > 0 && <span className="h-3 w-px bg-[#3a3a3a]" />}
              <span>{t}</span>
            </span>
          ))}
        </span>
      )}
    >
      {() => (
        <div className="p-3">
          <div className="flex items-center justify-between pb-3">
            <span className="text-[13.5px] font-medium">
              {mode === "video" ? tr("影片設定") : mode === "image" ? tr("圖片設定") : tr("生成設定")}
            </span>
            <button
              type="button"
              onClick={() => onChange(normalizeMiniMaxSettings(selectedModel, normalizeKlingSettings(selectedModel, { ...DEFAULT_SETTINGS, ...(mode === "video" ? { resolution: normalizeVideoResolution(selectedModel, DEFAULT_SETTINGS.resolution), seconds: Math.min(DEFAULT_SETTINGS.seconds, videoConstraintFor(selectedModel).maxSeconds) } : {}) })))}
              className="flex items-center gap-1 text-[12px] text-[#8a8a8a] transition-colors hover:text-white"
            >
              <IconReset className="h-[13px] w-[13px]" />
              {tr("重設")}
            </button>
          </div>

          <div className="border-t border-[#262626] pt-3">
            {(mode === "video" || mode === "image") && (
              <>
                <div className="pb-2 text-[12.5px] text-[#a8a8a8]">{tr("畫面比例")}</div>
                <div className="grid grid-cols-3 gap-2">
                  {(selectedModel === "gemini-omni-1.1-flash-preview" ? ["16:9","9:16"] as const : kling?.aspectRatios ?? minimax?.aspectRatios ?? ASPECT_RATIOS).map((r) => (
                    <Choice
                      key={r}
                      value={r}
                      icon={r === "auto"}
                      active={settings.aspectRatio === r}
                      onClick={() => set({ aspectRatio: r })}
                    />
                  ))}
                </div>
              </>
            )}

            {mode === "video" && videoConstraint && (
              <>
                <div className="pb-2 pt-4 text-[12.5px] text-[#a8a8a8]">{tr("解析度")}</div>
                <div className="grid grid-cols-3 gap-2">
                  {(draft ? ["480p"] : videoResolutionsForModel(selectedModel)).map((r) => (
                    <Choice key={r} value={r} active={settings.resolution === r} onClick={() => set({ resolution: r })} />
                  ))}
                </div>

                <div className="pb-2 pt-4 text-[12.5px] text-[#a8a8a8]">
                  {tr("時長")}{videoConstraint.maxSeconds < 30 && <span className="text-[#6d6d6d]">{tr("（此模型最長")} {videoConstraint.maxSeconds} {tr("秒）")}</span>}
                </div>
                {kling ? <div className="grid grid-cols-2 gap-2">{kling.secondsOptions.map(seconds => <Choice key={seconds} value={`${seconds}s`} active={settings.seconds === seconds} onClick={() => set({ seconds })} />)}</div> : <div className="flex items-center gap-3">
                  <input
                    type="range"
                    aria-label={tr("時長")}
                    min={videoConstraint.minSeconds}
                    max={videoConstraint.maxSeconds}
                    step={1}
                    value={Math.min(settings.seconds, videoConstraint.maxSeconds)}
                    onChange={(e) => set({ seconds: Number(e.target.value) })}
                    className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-[#333] accent-white"
                  />
                  <div className="grid h-9 w-14 place-items-center rounded-lg bg-[#232323] text-[13px]">
                    {Math.min(settings.seconds, videoConstraint.maxSeconds)}
                  </div>
                </div>}
                {kling?.supportsAudio ? <div className="mt-4 border-t border-white/10 pt-4 text-xs"><label className="flex items-center justify-between gap-3"><span>{tr("生成聲音")}</span><input type="checkbox" checked={kling.nativeAudioOnly || (kling.nativeAudioResolutions.includes(settings.resolution) && settings.generateAudio !== false)} disabled={kling.nativeAudioOnly || !kling.nativeAudioResolutions.includes(settings.resolution)} onChange={event => set({ generateAudio: event.target.checked })} /></label>{kling.nativeAudioOnly ? <p className="mt-2 leading-5 text-[#999]">{klingText.nativeOnly}</p> : !kling.nativeAudioResolutions.includes(settings.resolution) ? <p className="mt-2 leading-5 text-[#999]">{klingText.audio1080}</p> : null}</div> : null}
                {minimax ? <div className="mt-4 border-t border-white/10 pt-4 text-xs"><label className="flex items-center justify-between gap-3"><span>{tr("生成聲音")}</span><input type="checkbox" checked disabled /></label><p className="mt-2 leading-5 text-[#999]">{klingText.nativeOnly}</p></div> : null}
                {isWanVideo(selectedModel) && <div className="mt-4 space-y-3 border-t border-white/10 pt-4 text-xs">
                  <label className="flex items-center justify-between gap-3"><span>{tr("生成聲音")}</span><input type="checkbox" checked={settings.generateAudio !== false} onChange={e=>set({generateAudio:e.target.checked})} /></label>
                  <label className="flex items-center justify-between gap-3"><span>{tr("提示詞潤飾")}</span><input type="checkbox" checked={settings.promptExtend === true} onChange={e=>set({promptExtend:e.target.checked})} /></label>
                  <p className="leading-5 text-[#999]">{tr("關閉潤飾可保留原始分鏡描述；聲音開關不影響費率。")}</p>
                </div>}
                {/^(?:(?:SIRAYA|NSFW)-Seedance-2\.6|SIRAYA-Seedance-2\.5|magi-2|happywan(?:-prime)?|kling-4\.5-preview|gemini-omni-1\.1-flash-preview)$/.test(selectedModel ?? "") && <label className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs"><span>{tr("生成聲音")}</span><input type="checkbox" disabled={fixedAudio} checked={fixedAudio || settings.generateAudio !== false} onChange={e=>set({generateAudio:e.target.checked})} /></label>}
              </>
            )}

            {mode === "image" && imageSizeOptions && (
              <>
                <div className="pb-2 pt-4 text-[12.5px] text-[#a8a8a8]">{tr("尺寸")}</div>
                <div className="grid grid-cols-2 gap-2">
                  {imageSizeOptions.map((s) => (
                    <Choice key={s} value={s} active={settings.size === s} onClick={() => set({ size: s })} />
                  ))}
                </div>

                <div className="pb-2 pt-4 text-[12.5px] text-[#a8a8a8]">{tr("生成張數")}</div>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3, 4].map((n) => (
                    <Choice
                      key={n}
                      value={String(n)}
                      active={settings.imageCount === n}
                      onClick={() => set({ imageCount: n })}
                    />
                  ))}
                </div>
              </>
            )}

            {mode === "text" && (
              <>
                <div className="pb-2 text-[12.5px] text-[#a8a8a8]">{tr("回覆長度上限（tokens）")}</div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={256}
                    max={8192}
                    step={256}
                    value={settings.maxTokens}
                    onChange={(e) => set({ maxTokens: Number(e.target.value) })}
                    className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-[#333] accent-white"
                  />
                  <div className="grid h-9 w-16 place-items-center rounded-lg bg-[#232323] text-[13px]">
                    {settings.maxTokens}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Popover>
  );
}
