"use client";

import { isNewModel, newestFirst } from "@/lib/modelNew";
import { useId, useMemo, useState } from "react";
import ModelLogo from "@/components/ModelLogo";
import { useLocale } from "@/lib/i18n/client";
import { businessOperationsCopy } from "@/lib/i18n/businessOperations";
import type { BusinessModel, BusinessUnavailableModel } from "./types";
import styles from "./BusinessOperations.module.css";

interface Props { models: BusinessModel[]; unavailableModels: BusinessUnavailableModel[]; upstreamTotal: number; loading: boolean; onRefresh: () => void; onChoose: (id: string) => void }
export default function BusinessModelCatalog({ models, unavailableModels, upstreamTotal, loading, onRefresh, onChoose }: Props) {
  const locale = useLocale(), t = businessOperationsCopy(locale), searchId = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const entries = useMemo(() => [
    ...newestFirst(models).map(model => ({ id: model.id, name: model.displayName, category: model.modality as string, adult: model.nsfw, ready: true, reason: "" })),
    ...unavailableModels.map(model => ({ id: model.id, name: model.displayName, category: model.category as string, adult: !!model.nsfw, ready: false, reason: model.reason })),
  ].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)), [models, unavailableModels]);
  const categories = ["all", "image", "video", "text", "tool", "adultModels"] as const;
  const visible = entries.filter(entry => (category === "all" || (category === "adultModels" ? entry.adult : category === "tool" ? !["image", "video", "text"].includes(entry.category) : entry.category === category)) && `${entry.id} ${entry.name}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const categoryText = (value: string) => value === "image" || value === "video" || value === "text" || value === "audio" ? t[value] : t.tool;
  return <section className={styles.page} aria-label={t.modelsTitle}>
    <div className={styles.toolbar}><label className={styles.search} htmlFor={searchId}><span className={styles.visuallyHidden}>{t.search}</span><input id={searchId} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search} /></label><button type="button" className={styles.button} onClick={onRefresh} disabled={loading}>{loading ? t.refreshing : t.refresh}</button></div>
    <div className={styles.catalogMeta}><div className={styles.filters} role="group" aria-label={t.models}>{categories.map(value => <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}>{t[value]}</button>)}</div><span role="status" title={t.count.replace("{count}", String(upstreamTotal || entries.length))}>{t.count.replace("{count}", String(visible.length))}</span></div>
    <div className={styles.modelRows} aria-busy={loading}>{visible.map(entry => <article className={styles.modelRow} key={entry.id}>
      <ModelLogo id={entry.id} size={32} />
      <div className={styles.modelIdentity}><h3>{entry.name}{entry.ready && isNewModel(entry.id, models) && <small className="ms-2 text-[10px] text-[#7ff0cd]">NEW</small>}</h3><p>{entry.id}</p>
        {!entry.ready && <p>{entry.reason === "retired" ? t.retired : entry.reason === "adapter_pending" ? t.adapterPending : t.adapterRequired}</p>}
      </div>
      <span className={styles.category}>{categoryText(entry.category)}{entry.adult ? ` · ${t.adultModels}` : ""}</span>
      <div className={styles.modelAction}>{entry.ready
        ? <button type="button" className={styles.button} onClick={() => onChoose(entry.id)}>{t.useModel}<span aria-hidden="true">↗</span></button>
        : <span className={styles.notReady}>{entry.reason === "dedicated_tool" ? t.dedicated : t.disabled}</span>}</div>
    </article>)}</div>
    {!visible.length && <p className={styles.empty} role="status">{loading ? t.refreshing : t.noModels}</p>}
  </section>;
}
