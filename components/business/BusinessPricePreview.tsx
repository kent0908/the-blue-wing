"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n/locale";
import { businessPricePreviewCopy } from "@/lib/i18n/businessPricePreview";
import type { BusinessPricePreview as Preview, BusinessPriceSettings } from "@/lib/businessPricePreview";
import styles from "./Business.module.css";

// Read only metadata through the same preview paths used by the asset picker.
// Never send a media URL, filename, or asset ID to the quote endpoint.
function clipSeconds(src: string, signal: AbortSignal) {
  return new Promise<number | null>(resolve => {
    if (!src || signal.aborted) return resolve(null);
    const video = document.createElement("video");
    const cancel = () => finish(null);
    const timer = window.setTimeout(cancel, 4000);
    function finish(seconds: number | null) {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      video.onerror = video.onloadedmetadata = null;
      video.removeAttribute("src");
      video.load();
      resolve(seconds);
    }
    signal.addEventListener("abort", cancel, { once: true });
    video.preload = "metadata";
    video.onerror = cancel;
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null);
    video.src = src;
  });
}

export default function BusinessPricePreview({ requestId, settings, locale, onSettled, duration, onPending }: {
  requestId: string; settings: BusinessPriceSettings; locale: Locale; onSettled: (requestId: string, hasTotal: boolean) => void;
  duration?: { min?: number; max?: number; fallback?: number; editing: boolean; clips: string[] };
  onPending?: () => void;
}) {
  const [result, setResult] = useState<{ request: string; value: Preview | null }>();
  const clips = JSON.stringify(settings.videoInput ? duration?.clips ?? [] : []);
  const [metadata, setMetadata] = useState<{ clips: string; seconds: number | null }>();
  const [manualInput, setManualInput] = useState("");
  const [manualOutput, setManualOutput] = useState<string>();
  const measuring = clips !== "[]" && metadata?.clips !== clips;
  useEffect(() => {
    if (clips === "[]") return;
    const controller = new AbortController();
    const sources: string[] = JSON.parse(clips);
    Promise.all(sources.map(src => clipSeconds(src, controller.signal))).then(values => {
      if (controller.signal.aborted) return;
      const sum = values.reduce<number>((n, v) => n + (v ?? 0), 0);
      setMetadata({ clips, seconds: values.includes(null) || sum > 3600 ? null : Math.round(sum * 1000) / 1000 });
    });
    return () => controller.abort();
  }, [clips]);
  const measured = metadata?.clips === clips ? metadata.seconds : undefined;
  const inputSeconds = measured ?? (Number(manualInput) > 0 && Number(manualInput) <= 3600 ? Number(manualInput) : undefined);
  const automatic = settings.kind === "video" && !(settings.seconds && settings.seconds > 0);
  const min = Math.max(1, duration?.min ?? 1), max = duration?.max ?? 120;
  const suggested = duration?.editing && inputSeconds ? Math.round(inputSeconds) : duration?.fallback || 5;
  const assumed = manualOutput ?? String(Math.max(min, Math.min(max, suggested)));
  const valid = Number.isInteger(Number(assumed)) && Number(assumed) >= min && Number(assumed) <= max;
  const request = JSON.stringify({ ...settings, inputSeconds, seconds: automatic && valid ? Number(assumed) : settings.seconds });
  const editingKey = JSON.stringify([manualInput, manualOutput]);
  const preview = !measuring && result?.request === request ? result.value : undefined;
  const t = businessPricePreviewCopy(locale);
  useEffect(() => {
    if (measuring) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (controller.signal.aborted) return;
      let value: Preview | null = null;
      try {
        const response = await fetch("/api/business/price-preview", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: request, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
        });
        if (response.ok) value = (await response.json()).preview ?? null;
      } catch { /* A failed read leaves the price unknown. */ }
      if (!controller.signal.aborted) {
        setResult({ request, value });
        onSettled(requestId, !!value?.total);
      }
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [onSettled, request, requestId, measuring, editingKey]);

  const money = (amount: string) => {
    const n = Number(amount);
    if (n > 0 && n < 0.000001) return "< USD 0.000001";
    const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "code", minimumFractionDigits: 2, maximumFractionDigits: 6 });
    return currency.format(n);
  };
  const range = ({ low, high }: { low: string; high: string }) => money(low) === money(high) ? money(low) : money(low) + " – " + money(high);
  const rates = preview?.rates.length ? <ul className={styles.quoteRates}>{preview.rates.map(rate =>
    <li key={rate.unit}><span>{rate.unit === "inputSecond" ? t.inputSecond : t.units[rate.unit]}</span><b>{range(rate)}</b></li>)}</ul> : null;
  const video = preview?.video;
  const needsInput = !!duration && settings.videoInput && !measuring && !measured &&
    (manualInput !== "" || preview?.reason === "inputDuration");

  return <section className={styles.pricePreview} aria-label={t.title} aria-live="polite" aria-busy={preview === undefined}>
    <div className={styles.quoteHeading}><h3>{t.title}</h3></div>
    {needsInput && <label className={styles.quoteDuration}>{t.inputLabel}<input type="number" min="0.001" step="0.001" max="3600" value={manualInput}
      onChange={e => { onPending?.(); setManualInput(e.target.value); }} /></label>}
    {automatic && <><label className={styles.quoteDuration}>{t.outputLabel}<input type="number" min={min} max={max} value={assumed}
      onChange={e => { onPending?.(); setManualOutput(e.target.value); }} /></label><p>{t.autoNote}</p></>}
    {preview === undefined ? <p>{t.loading}</p>
      : preview?.total ? <>
        <div className={styles.quoteTotal}><span>{settings.kind === "video" ? t.videoEstimate : t.estimate}</span><strong>{video ? money(video.estimate) : range(preview.total)}</strong></div>
        {video ? <>
          <p>{[settings.resolution?.toUpperCase(), video.assumedAspect ? t.adaptive : settings.aspect,
            t.output + " " + video.seconds + "s", video.inputSeconds && t.input + " " + video.inputSeconds + "s",
            settings.audio === undefined ? null : settings.audio ? t.audioOn : t.audioOff].filter(Boolean).join(" · ")}</p>
          {video.inputSeconds && video.tokens ? <p>{t.minimum}</p> : null}
          {preview.labelAdjusted && <p>{t.adjusted}</p>}
        </> : <p>{t.basis[preview.total.basis]}</p>}
      </> : <p>{t[preview?.reason ?? "unavailable"]}</p>}
    {rates && <details><summary>{video ? t.breakdown : t.rateDetails}</summary>
      {video?.tokens && <p>{t.basis.videoTokens} · {video.tokens.toLocaleString(locale)} tokens</p>}
      {video?.assumedAspect && preview?.total && preview.total.low !== preview.total.high && <p>{range(preview.total)}</p>}
      {rates}
      <a href="https://console.siraya.ai/models" target="_blank" rel="noreferrer">{t.priceSource} ↗</a>
    </details>}
    <p className={styles.quoteFoot}>{t.noCharge}{preview?.rates.length ? " " + t.settlement : ""}</p>
  </section>;
}
