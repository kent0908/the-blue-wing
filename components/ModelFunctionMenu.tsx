"use client";
import { useRef, useState } from 'react';
import ModelLogo from './ModelLogo';
import { getGenerationModes } from '@/lib/generationModes';
import { modelLabel } from '@/lib/modelLabel';
import { getImageModel } from '@/lib/imageModels';
import { isNewModel, newestFirst } from '@/lib/modelNew';
import { useT } from '@/lib/i18n/client';
import { modeLabel } from '@/lib/i18n/dict';
import type { Mode } from '@/lib/types';
import styles from './ModelFunctionMenu.module.css';
import { useTr } from "@/lib/i18n/client";

export default function ModelFunctionMenu({ models, mode, selectedModel, selectedOperation, onSelect, loading, error }: {
  models: { id: string; displayName?: string; disabled?: boolean }[]; mode: Mode; selectedModel: string; selectedOperation: string;
  onSelect: (model: string, operation?: string) => void; loading: boolean; error: string | null;
}) {
  const tr = useTr();
  const t = useT();
  const [preview, setPreview] = useState(selectedModel);
  const visible = models.find(model => model.id === preview && !model.disabled) ?? models.find(model => !model.disabled);
  const functions = visible && (mode === 'image' || mode === 'video') ? getGenerationModes(visible.id, mode) : [];
  const functionPanel = useRef<HTMLDivElement>(null);
  const modelPanel = useRef<HTMLDivElement>(null);
  return <div className={styles.root} aria-label={tr("模型與功能選單")}>
    <div ref={modelPanel} className={styles.list} aria-label={tr("模型清單")}>
      <div className={styles.heading}>{t.nav.modelsHeading}</div>
      {error && <p role="alert" className={styles.empty}>{tr(error)}</p>}
      {!models.length && <p className={styles.empty}>{loading ? t.nav.loading : tr("此模式目前沒有可用模型")}</p>}
      {newestFirst(models).map(model => {
        const hasFunctions = (mode === 'image' || mode === 'video') && getGenerationModes(model.id, mode).length > 0;
        return <button key={model.id} type="button" disabled={model.disabled} className={styles.model} aria-expanded={visible?.id === model.id} onMouseEnter={() => setPreview(model.id)} onFocus={() => setPreview(model.id)} onClick={() => { setPreview(model.id); if (!hasFunctions) onSelect(model.id); }} onKeyDown={event => { if (event.key === 'ArrowRight' && hasFunctions) { event.preventDefault(); functionPanel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(); } }}>
          <ModelLogo id={model.id} size={27} /><span>{modelLabel(model.displayName || getImageModel(model.id)?.name || model.id)}{model.disabled && <small>{tr("尚未開放")}</small>}</span>{isNewModel(model.id, models) && <em className={styles.newTag}>NEW</em>}<small>{model.disabled ? '' : model.id === selectedModel ? '✓' : hasFunctions ? '›' : ''}</small>
        </button>;
      })}
    </div>
    <div ref={functionPanel} className={styles.functions} aria-label={tr("模型功能")} onKeyDown={event => { if (event.key === 'ArrowLeft') { event.preventDefault(); modelPanel.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.focus(); } }}>
      <div className={styles.heading}>{visible ? modelLabel(visible.displayName || getImageModel(visible.id)?.name || visible.id) : t.nav.modelFunctions}</div>
      {functions.map(item => <button key={item.id} type="button" className={styles.function} disabled={!item.enabled} aria-pressed={selectedModel === visible?.id && selectedOperation === item.id} onClick={() => { if (visible && item.enabled) onSelect(visible.id, item.id); }}>
        {modeLabel(t, item.id, item.label)}{selectedModel === visible?.id && selectedOperation === item.id ? ' ✓' : ''}
        {!item.enabled && <small>{tr(item.reason) || tr("尚未開放")}</small>}
      </button>)}
      {visible && !functions.length && <p className={styles.empty}>{tr("點選模型即可使用標準生成。")}</p>}
    </div>
  </div>;
}
