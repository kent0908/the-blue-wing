"use client";

import { useRef, useState } from "react";
import BusinessPrompt, { type MentionCandidate } from "@/components/business/BusinessPrompt";
import { allocateMention, type MentionBindings } from "@/lib/businessMentions";
import { businessCopy } from "@/lib/i18n/business";
import { useLocale } from "@/lib/i18n/client";

const samples: MentionCandidate[] = ["候船", "提燈"].map((name, i) => ({
  key: "demo:" + i, name, type: "image", src: "/studio-design-preview/media/shot-" + (i * 2 + 1) + ".webp",
}));

export default function MentionsPreview() {
  const t = businessCopy(useLocale());
  const [items, setItems] = useState(samples);
  const [prompt, setPrompt] = useState("");
  const bindings = useRef<MentionBindings>({});
  const tagFor = (asset: MentionCandidate) => allocateMention({ ...asset, type: asset.type ?? "image" }, bindings.current);
  return <main className="mx-auto my-10 w-full max-w-2xl rounded-xl bg-[#111916] p-5 text-[#e2eae5]">
    <h1 className="mb-6 text-2xl font-semibold">The Blue Wing</h1>
    <BusinessPrompt value={prompt} onChange={setPrompt} label={t.prompt} placeholder={t.promptPlaceholder}
      maxLength={12000} note={t.keyWarning} mode="local" assets={[]} attached={items}
      selectedKeys={new Set(items.map(item => item.key))} tagFor={tagFor} boundTags={() => Object.keys(bindings.current)}
      onPick={asset => {
        const tag = tagFor(asset);
        bindings.current[tag] = asset.key;
        if (!items.some(item => item.key === asset.key)) setItems(current => [...current, asset]);
        return tag;
      }} />
  </main>;
}
