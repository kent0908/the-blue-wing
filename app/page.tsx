"use client";

import styles from "@/components/HomeEditorial.module.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import TemplatePreview from '@/components/TemplatePreview';
import { CANVAS_PREVIEWS } from '@/lib/officialTemplates';
import OfficialTemplates from '@/components/OfficialTemplates';
import { HomeSeason, ScreeningRoom, Archive } from "@/components/FilmSeason";
import HeroCarousel from "@/components/HeroCarousel";
import IndustryCreativeHub from "@/components/IndustryCreativeHub";
import { SeedanceDraftHomeEntry } from "@/components/SeedanceDraftShowcase";
import { IconArrowRight, IconModel, IconPlus, IconSparkle } from "@/components/Icons";
import { fetchPublicCatalog, type PublicModel } from "@/lib/publicPicker";
import { showcaseBadge } from "@/lib/modelNew";
import ModelLogo from "@/components/ModelLogo";
import { useT, useTr } from "@/lib/i18n/client";

interface Block {
  id: number;
  title: string;
  subtitle: string;
  badge: string | null;
  imageUrl: string | null;
  targetMode: string | null;
  modelId: string | null;
  prompt: string | null;
  /** built-in blocks only: dictionary key so the label follows the UI language (admin-entered blocks show their own text) */
  tKey?: string;
}

const DEFAULT_SHOWCASE: Block[] = [
  { id: -1, tKey: "seedance20", title: "Seedance 2.5", subtitle: "電影級影片生成", badge: "熱門", imageUrl: null, targetMode: "video", modelId: "SIRAYA-Seedance-2.5", prompt: null },
  { id: -2, tKey: "gptImage", title: "GPT image 2.5 sunburst", subtitle: "更清晰的圖像創作", badge: null, imageUrl: null, targetMode: "image", modelId: "gpt-image-2.5-sunburst", prompt: null },
  { id: -3, tKey: "seedream5", title: "Seedream 5.0 pro", subtitle: "生產級視覺創作", badge: null, imageUrl: null, targetMode: "image", modelId: "Dola-Seedream-5.0-pro", prompt: null },
  { id: -4, tKey: "veo31", title: "Veo 3.1", subtitle: "原生音軌、電影級畫面", badge: null, imageUrl: null, targetMode: "video", modelId: "veo-3.1-generate-001", prompt: null },
];

const DEFAULT_TEMPLATES: Block[] = [
  { id: -5, tKey: "keyframe", title: "關鍵影格攝影機", subtitle: "用關鍵影格控制攝影機移動", badge: null, imageUrl: null, targetMode: "video", modelId: null, prompt: null },
  { id: -6, tKey: "storyboard", title: "故事板網格", subtitle: "將創意轉化為多幀場景", badge: null, imageUrl: null, targetMode: "image", modelId: null, prompt: null },
  { id: -7, tKey: "shots", title: "鏡頭設計師", subtitle: "創造電影級攝影機角度", badge: null, imageUrl: null, targetMode: "video", modelId: null, prompt: null },
  { id: -8, tKey: "color", title: "電影色彩", subtitle: "添加豐富的電影風格色調", badge: null, imageUrl: null, targetMode: "image", modelId: null, prompt: null },
];

function hrefFor(b: Block): string {
  const p = new URLSearchParams();
  if (b.targetMode) p.set("mode", b.targetMode);
  if (b.modelId) p.set("model", b.modelId);
  if (b.prompt) p.set("q", b.prompt);
  if (b.id > 0) p.set("preset", String(b.id));
  const qs = p.toString();
  return qs ? `/studio?${qs}` : "/studio?mode=video";
}

// Restored 2026-09-07: this is the real 首頁 — it had been displaced by the
// marketing/intro page (now its own independent route, app/landing/page.tsx)
// when that was first built. The sidebar footer links back to that experience.
export default function HomePage() {
  const router = useRouter();
  const t = useT();
  const tr = useTr();
  // Built-in blocks carry a dictionary key; anything an admin typed is shown as-is.
  const showcaseSub = (b: Block) => (b.tKey && b.tKey in t.home.showcase ? t.home.showcase[b.tKey as keyof typeof t.home.showcase] : b.subtitle);
  const templateText = (b: Block): [string, string] => (b.tKey && b.tKey in t.home.templates ? t.home.templates[b.tKey as keyof typeof t.home.templates] : [b.title, b.subtitle]);
  const badgeText = (b: string) => (b === "熱門" ? t.home.hot : b === "新" ? t.home.new : b);

  const [playingCanvas, setPlayingCanvas] = useState<string|null>(null);
  const [prompt, setPrompt] = useState("");
  const [catalog, setCatalog] = useState<PublicModel[]>([]);
  const [showcase, setShowcase] = useState<Block[]>(DEFAULT_SHOWCASE);
  const [templates, setTemplates] = useState<Block[]>(DEFAULT_TEMPLATES);

  useEffect(() => {
    fetchPublicCatalog().then(setCatalog).catch(() => {});
    fetch("/api/home-blocks")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        // Real bug found 2026-09-08: an admin config with SOME rows but all
        // of them blank-titled (e.g. one half-filled-in draft row) used to
        // wipe out the built-in DEFAULT_SHOWCASE/DEFAULT_TEMPLATES entirely —
        // `j.showcase.length` was truthy (one row), so this always called
        // setShowcase, and the .filter() then produced an empty array,
        // leaving the row on the live site down to just the one hardcoded
        // "Seedance 2.5" card with nothing beside it. Only replace the
        // defaults when there's at least one REAL (non-blank-title) row to
        // show instead.
        if (Array.isArray(j.showcase)) {
          const real = j.showcase.filter((b: Block) => b.title?.trim());
          if (real.length) setShowcase(real);
        }
        if (Array.isArray(j.template)) {
          const real = j.template.filter((b: Block) => b.title?.trim());
          if (real.length) setTemplates(real);
        }
      })
      .catch(() => {});
  }, []);

  // Apply the same availability check to edited blocks and built-in cards.
  const usable = (b: Block) => !b.modelId || catalog.some(m =>
    m.available && m.id === b.modelId && m.modality === b.targetMode);
  const publicCards = showcase.filter(usable).map(b => ({
    ...b, badge: showcaseBadge(b.badge, b.modelId, catalog),
  }));

  const start = () => {
    const q = prompt.trim();
    router.push(`/studio?mode=video${q ? `&q=${encodeURIComponent(q)}` : ""}`);
  };

  return (
    <div className={`${styles.home} relative h-full overflow-y-auto`}>
      <div className={styles.container}>
        <ScreeningRoom><HomeSeason /></ScreeningRoom>
        <div className="pointer-events-none mb-10 flex flex-col items-center justify-center gap-3 xl:flex-row">
          <div className="pointer-events-auto flex w-full max-w-[600px] items-center gap-3 rounded-full border border-[#2a2a2a] bg-[#161616] py-2 pl-3 pr-2">
            <button aria-label={t.home.toAssets} onClick={() => router.push("/assets")} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#242424] text-[#9a9a9a] transition-colors hover:text-white">
              <IconPlus className="h-4 w-4" />
            </button>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && start()}
              placeholder={t.home.placeholder}
              className="min-w-0 flex-1 bg-transparent text-[14px] text-white placeholder:text-[#6d6d6d] focus:outline-none"
            />
            <button
              onClick={start}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#f4f4ed] px-4 text-[13.5px] font-semibold text-[#111] hover:bg-white"
            >
              <IconSparkle className="h-4 w-4" />
              {t.home.start}
            </button>
          </div>
        </div>
        <IndustryCreativeHub />
        <Archive><HeroCarousel /></Archive>

        <div className={styles.models}>
          <Link
            href="/studio?mode=video"
            className={styles.featuredModel}
          >
            <div className="text-[15px] font-semibold text-[#d4e8e1]">{t.nav.video}</div>
            <div className="mt-3 flex items-center gap-1 text-[13px] text-[#d4e8e1]/80">
              {t.home.tryNow} <IconArrowRight className="h-3.5 w-3.5" />
            </div>
          </Link>

          {publicCards.slice(0, 4).map((m) => (
            <Link
              key={m.id}
              href={hrefFor(m)}
              className={styles.model}
            >
              {m.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- public content proxy
                <img src={m.imageUrl} alt="" className="h-24 w-full object-cover" />
              ) : m.modelId ? (
                <div className="grid h-24 w-full place-items-center bg-[#181818]">
                  <ModelLogo id={m.modelId} size={44} />
                </div>
              ) : (
                <div className="grid h-24 w-full place-items-center bg-[#181818]">
                  <IconModel className="h-7 w-7 text-white" />
                </div>
              )}
              <div className="flex flex-1 flex-col justify-center gap-1 p-4">
                <div className="text-[14px] font-medium">{m.title}
                  {m.badge && <span className="bw-badge ms-1" style={{ color: m.badge === "熱門" ? "var(--bw-hot)" : "var(--bw-mint)" }}>{badgeText(m.badge)}</span>}
                </div>
                <div className="text-[12px] text-[#7d7d7d]">{showcaseSub(m)}</div>
              </div>
            </Link>
          ))}
        </div>

        <SeedanceDraftHomeEntry />

        <section id="canvas-showcase" className={styles.workshop}>
          <div className={styles.sectionHeading}><div><h2>{t.home.canvasHeading}</h2></div><Link href="/canvas">{tr("探索工作流")} ↗</Link></div>
          <div className={styles.workshopGrid}>
            {templates.filter(usable).slice(0, 8).map((c) => { const preview=CANVAS_PREVIEWS.find(p=>p.title===c.title); return (
              <div key={c.id} className="group">
                {preview ? <TemplatePreview id={preview.id} revision={preview.revision} title={templateText(c)[0]} active={playingCanvas===preview.id} onToggle={()=>setPlayingCanvas(playingCanvas===preview.id?null:preview.id)}/> : c.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- public content proxy
                  <img
                    src={c.imageUrl}
                    alt=""
                    className="aspect-[4/3] w-full rounded-xl object-cover transition-transform group-hover:-translate-y-0.5"
                  />
                ) : (
                  <div
                    className="aspect-[4/3] rounded-xl transition-transform group-hover:-translate-y-0.5"
                    style={{ background: "#181818" }}
                  />
                )}
                <Link href={preview&&c.id<0?`/studio?mode=video&operation=freestyle&official=${preview.id}`:hrefFor(c)} className="mt-3 block text-[14px] font-medium hover:text-[#76dfbf]">{templateText(c)[0]} ↗</Link>
                <div className="text-[12.5px] text-[#7d7d7d]">{templateText(c)[1]}</div>
              </div>
            )})}
          </div>
        </section>
        <OfficialTemplates />
      </div>
    </div>
  );
}
