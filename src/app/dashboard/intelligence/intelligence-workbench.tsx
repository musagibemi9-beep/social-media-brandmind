"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

type BrandOption = { id: string; name: string };
type Assessment = {
  reasoningMethod?: "hosted_free_model" | "built_in_rules";
  goal: string;
  currentUnderstanding: string;
  missingKnowledge: Array<{ question: string; whyItMatters: string; decisionImpact: string }>;
  researchRequired: boolean;
  researchRationale: string;
  researchQueries: string[];
  clarificationQuestions: string[];
  nextAction: "clarify" | "research" | "act" | "stop";
  confidence: number;
};
type Result = {
  status: "needs_clarification" | "ready_for_action" | "stopped" | "research_unavailable" | "research_limit_reached";
  assessment: Assessment;
  evidence: Array<{ title: string; url: string; snippet: string; retrievedAt: string }>;
  researchPerformed: boolean;
};

export default function IntelligenceWorkbench({ brands, workspaceName }: { brands: BrandOption[]; workspaceName: string }) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [goal, setGoal] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function assessGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const response = await fetch("/api/ai/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, goal }),
      });
      const payload = await response.json() as { result?: Result; error?: string };
      if (!response.ok || !payload.result) throw new Error(payload.error || "The intelligence assessment could not be completed.");
      setResult(payload.result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The intelligence assessment failed.");
    } finally {
      setLoading(false);
    }
  }

  const statusLabel: Record<Result["status"], string> = {
    needs_clarification: "Needs clarification",
    ready_for_action: "Ready for next step",
    stopped: "Stopped safely",
    research_unavailable: "Research unavailable",
    research_limit_reached: "More research needed",
  };

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_80%_0%,rgba(124,58,237,.13),transparent_30rem),radial-gradient(circle_at_8%_25%,rgba(34,211,238,.06),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-[linear-gradient(135deg,rgba(124,58,237,.18),rgba(255,255,255,.035)_46%,rgba(34,211,238,.08))] p-6 sm:p-8">
          <div className="relative">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/60">{workspaceName} · Intelligence Engine</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Understand before acting.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/55">
              Give BrandMind a goal. It will assess what it knows, identify important gaps, decide whether research is worthwhile, and explain its next step. It will not publish or change your accounts.
            </p>
          </div>
        </header>

        {brands.length === 0 ? (
          <section className="mt-6 rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-6">
            <h2 className="text-lg font-semibold">Add a brand first</h2>
            <p className="mt-2 text-sm text-white/50">BrandMind needs brand context to make useful, specific assessments.</p>
            <Link href="/dashboard/brands" className="mt-4 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950">Open brands</Link>
          </section>
        ) : (
          <section className="mt-6 rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7">
            <form onSubmit={assessGoal} className="grid gap-5">
              <label className="grid gap-2 text-sm font-semibold text-white/80">
                Brand
                <select value={brandId} onChange={(event) => setBrandId(event.target.value)} required className="rounded-xl border border-white/10 bg-[#101116] px-4 py-3 text-sm text-white outline-none focus:border-violet-300/60">
                  {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-semibold text-white/80">
                What are you trying to understand or achieve?
                <textarea value={goal} onChange={(event) => setGoal(event.target.value)} required minLength={3} maxLength={4000} rows={4} placeholder="Example: We want to increase meaningful engagement. Help me determine what we need to learn before choosing a strategy." className="resize-y rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm font-normal leading-6 text-white outline-none placeholder:text-white/25 focus:border-violet-300/60" />
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={loading || !brandId || goal.trim().length < 3} className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50">
                  {loading ? "Assessing the goal…" : "Assess and decide"}
                </button>
                <span className="text-xs text-white/35">Research is bounded. No publishing actions are available here.</span>
              </div>
            </form>
          </section>
        )}

        {error ? <div role="alert" className="mt-5 rounded-2xl border border-rose-300/20 bg-rose-400/[0.07] p-4 text-sm leading-6 text-rose-100">{error}</div> : null}

        {result ? (
          <section aria-live="polite" className="mt-6 grid gap-5">
            <article className="rounded-[26px] border border-white/[0.09] bg-white/[0.035] p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/55">Decision assessment</p>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-white/70">{statusLabel[result.status]}</span>
              </div>
              <h2 className="mt-3 text-xl font-semibold">{result.assessment.goal}</h2>
              <p className="mt-3 text-sm leading-6 text-white/60">{result.assessment.currentUnderstanding}</p>
              <p className="mt-3 text-sm leading-6 text-white/45">{result.assessment.researchRationale}</p>
              <p className="mt-2 text-xs text-white/40">Reasoning: {result.assessment.reasoningMethod === "built_in_rules" ? "Built-in algorithms (no model API call)" : "Free-tier hosted model"}</p>
              <div className="mt-5 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/65">{result.assessment.reasoningMethod === "built_in_rules" ? "Heuristic confidence" : "Model confidence estimate"}: {Math.round(result.assessment.confidence * 100)}%</span>
                <span className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/65">Research performed: {result.researchPerformed ? "Yes" : "No"}</span>
                <span className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/65">Research required: {result.assessment.researchRequired ? "Yes" : "No"}</span>
              </div>
            </article>

            {result.assessment.clarificationQuestions.length ? (
              <article className="rounded-[24px] border border-amber-200/15 bg-amber-200/[0.04] p-5">
                <h3 className="font-semibold text-amber-100">What BrandMind needs to clarify</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-white/70">
                  {result.assessment.clarificationQuestions.map((question, index) => <li key={index}>{question}</li>)}
                </ul>
              </article>
            ) : null}

            {result.assessment.missingKnowledge.length ? (
              <article className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5">
                <h3 className="font-semibold">Knowledge gaps that matter</h3>
                <div className="mt-4 grid gap-3">
                  {result.assessment.missingKnowledge.map((gap, index) => (
                    <div key={index} className="rounded-xl border border-white/[0.07] bg-black/10 p-4">
                      <p className="text-sm font-semibold text-white/85">{gap.question}</p>
                      <p className="mt-2 text-sm leading-6 text-white/55">{gap.whyItMatters}</p>
                      <p className="mt-2 text-xs leading-5 text-violet-100/60">Decision impact: {gap.decisionImpact}</p>
                    </div>
                  ))}
                </div>
              </article>
            ) : null}

            {result.assessment.researchQueries.length ? (
              <article className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5">
                <h3 className="font-semibold">Research plan</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-white/65">
                  {result.assessment.researchQueries.map((query, index) => <li key={index}>{query}</li>)}
                </ul>
              </article>
            ) : null}

            {result.evidence.length ? (
              <article className="rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5">
                <h3 className="font-semibold">Retrieved evidence</h3>
                <div className="mt-4 grid gap-3">
                  {result.evidence.map((source) => (
                    <div key={source.url} className="rounded-xl border border-white/[0.07] p-4">
                      <a href={source.url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-violet-100 underline decoration-violet-200/30 underline-offset-4">{source.title}</a>
                      <p className="mt-2 text-sm leading-6 text-white/55">{source.snippet}</p>
                      <p className="mt-2 break-all text-[11px] text-white/30">{source.url}</p>
                    </div>
                  ))}
                </div>
              </article>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  );
}
