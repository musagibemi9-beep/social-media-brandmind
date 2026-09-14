"use client";

import { useState } from "react";
import type { BrandBrainAutoSetupResult } from "@/lib/brand/brand-brain-auto-setup-types";
import { reviewBrandBrainAnalysis } from "@/lib/brand/brand-brain-review-client";

const profileFields = [
  ["mission", "Mission"], ["vision", "Vision"], ["audience", "Audience"], ["positioning", "Positioning"], ["toneOfVoice", "Tone of voice"],
] as const;
const arrayFields = [
  ["values", "Values"], ["contentPillars", "Content pillars"], ["preferredVocabulary", "Preferred vocabulary"], ["prohibitedVocabulary", "Prohibited vocabulary"],
] as const;
const identityFields = [
  ["primaryColor", "Primary color"], ["secondaryColor", "Secondary color"], ["accentColor", "Accent color"], ["backgroundColor", "Background color"], ["textColor", "Text color"],
  ["headingFont", "Heading font"], ["bodyFont", "Body font"], ["visualStyle", "Visual style"], ["imageryRules", "Imagery rules"], ["logoRules", "Logo rules"],
] as const;

type Props = { brandId: string; analysisId: string; initialResult: BrandBrainAutoSetupResult };

export default function BrandBrainReview({ brandId, analysisId, initialResult }: Props) {
  const [result, setResult] = useState(initialResult);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  function setProfile(key: string, value: string | string[]) {
    setResult((current) => ({ ...current, profile: { ...current.profile, [key]: value } }));
    setSaved(false);
  }
  function setIdentity(key: string, value: string) {
    setResult((current) => ({ ...current, identity: { ...current.identity, [key]: value } }));
    setSaved(false);
  }
  function setKnowledge(index: number, key: "title" | "knowledgeType" | "content", value: string) {
    setResult((current) => ({ ...current, knowledge: current.knowledge.map((item, i) => i === index ? { ...item, [key]: value } : item) }));
    setSaved(false);
  }

  async function approve() {
    setSaving(true); setError("");
    try {
      await reviewBrandBrainAnalysis(brandId, analysisId, result);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to approve Brand Brain.");
    } finally { setSaving(false); }
  }

  return (
    <section className="mt-8 space-y-6">
      <div className="rounded-xl border bg-white p-5">
        <div className="flex items-center justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Pending review</p><h2 className="mt-1 text-lg font-semibold">Brand profile</h2></div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Not approved</span>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {profileFields.map(([key, label]) => <Field key={key} label={label} value={typeof result.profile[key] === "string" ? String(result.profile[key] ?? "") : ""} onChange={(value) => setProfile(key, value)} />)}
          {arrayFields.map(([key, label]) => <ArrayField key={key} label={label} value={Array.isArray(result.profile[key]) ? result.profile[key] as string[] : []} onChange={(value) => setProfile(key, value)} />)}
        </div>
      </div>

      <div className="rounded-xl border bg-white p-5">
        <div className="flex items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Pending review</p><h2 className="mt-1 text-lg font-semibold">Visual identity</h2></div></div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {identityFields.map(([key, label]) => <Field key={key} label={label} value={String(result.identity[key] ?? "")} onChange={(value) => setIdentity(key, value)} />)}
        </div>
      </div>

      <div className="rounded-xl border bg-white p-5">
        <div className="flex items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Pending review</p><h2 className="mt-1 text-lg font-semibold">Knowledge</h2></div><span className="text-sm text-zinc-500">{result.knowledge.length} items</span></div>
        <div className="mt-5 grid gap-4">
          {result.knowledge.map((item, index) => <article key={index} className="rounded-lg border p-4"><div className="grid gap-3 md:grid-cols-2"><Field label="Title" value={item.title} onChange={(value) => setKnowledge(index, "title", value)} /><Field label="Knowledge type" value={item.knowledgeType} onChange={(value) => setKnowledge(index, "knowledgeType", value)} /></div><label className="mt-3 block text-sm font-semibold">Content<textarea value={item.content} onChange={(e) => setKnowledge(index, "content", e.target.value)} className="mt-2 min-h-28 w-full rounded-lg border px-3 py-2 text-sm" /></label></article>)}
          {!result.knowledge.length && <p className="text-sm text-zinc-500">No knowledge was detected.</p>}
        </div>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="sticky bottom-4 flex items-center justify-end gap-3 rounded-xl border bg-white/95 p-4 shadow-lg backdrop-blur">
        {saved && <span className="text-sm font-medium text-emerald-700">Approved and saved.</span>}
        <button type="button" onClick={approve} disabled={saving} className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Approving…" : "Approve Brand Brain"}</button>
      </div>
    </section>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block text-sm font-semibold">{label}<textarea value={value} onChange={(e) => onChange(e.target.value)} className="mt-2 min-h-24 w-full rounded-lg border px-3 py-2 text-sm font-normal" /></label>;
}
function ArrayField({ label, value, onChange }: { label: string; value: string[]; onChange: (value: string[]) => void }) {
  return <label className="block text-sm font-semibold">{label}<textarea value={value.join("\n")} onChange={(e) => onChange(e.target.value.split("\n").map((v) => v.trim()).filter(Boolean))} className="mt-2 min-h-24 w-full rounded-lg border px-3 py-2 text-sm font-normal" /></label>;
}
