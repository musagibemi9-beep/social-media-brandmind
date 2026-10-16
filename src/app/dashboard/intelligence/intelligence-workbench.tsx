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

const suggestions = [
  { label: "Understand my audience", prompt: "Help me understand what we know about our audience, what is missing, and what evidence we need before choosing a content strategy." },
  { label: "Find content opportunities", prompt: "Identify promising content opportunities for this brand. Separate known facts from assumptions and research current evidence where useful." },
  { label: "Review my brand positioning", prompt: "Assess this brand's positioning and messaging. Identify strengths, gaps, and the evidence needed to make a sound decision." },
];

const surface = "rounded-2xl border border-white/[0.09] bg-white/[0.035]";
const muted = "text-sm leading-6 text-white/60";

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
      if (!response.ok || !payload.result) throw new Error(payload.error || "The assessment could not be completed. Try again.");
      setResult(payload.result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The assessment failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const status = {
    needs_clarification: { label: "Needs your input", tone: "border-amber-200/20 bg-amber-200/[0.07] text-amber-100" },
    ready_for_action: { label: "Ready for next step", tone: "border-emerald-200/20 bg-emerald-200/[0.07] text-emerald-100" },
    stopped: { label: "Paused safely", tone: "border-white/15 bg-white/[0.05] text-white/70" },
    research_unavailable: { label: "Research unavailable", tone: "border-rose-200/20 bg-rose-200/[0.07] text-rose-100" },
    research_limit_reached: { label: "Needs more research", tone: "border-amber-200/20 bg-amber-200/[0.07] text-amber-100" },
  }[result?.status ?? "ready_for_action"];

  return (
    <main className="min-h-[calc(100vh-4.25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col justify-between gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-cyan-200/75">{workspaceName} <span className="px-1 text-white/25">/</span> Intelligence</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">What do you need to figure out?</h1>
            <p className={`mt-2 max-w-2xl ${muted}`}>BrandMind checks what is known, spots important gaps, and uses research when it is available and useful. You stay in control.</p>
          </div>
          <Link href="/dashboard/brands" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/10 px-4 text-sm font-semibold text-white/75 transition hover:bg-white/[0.06]">Manage brands</Link>
        </header>

        {brands.length === 0 ? (
          <section className={`${surface} mt-6 p-6 sm:p-8`}>
            <h2 className="text-lg font-semibold">Start with a brand</h2>
            <p className={`mt-2 ${muted}`}>Choose a brand so the assessment can use its approved identity and knowledge.</p>
            <Link href="/dashboard/brands" className="mt-4 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950">Create a brand</Link>
          </section>
        ) : (
          <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,.7fr)]">
            <section className={`${surface} p-5 sm:p-6`}>
              <div className="mb-5">
                <h2 className="text-lg font-semibold">Start with a goal</h2>
                <p className="mt-1 text-sm text-white/45">Write it in your own words or start with an example.</p>
              </div>
              <div className="mb-5 flex flex-wrap gap-2">
                {suggestions.map((item) => (
                  <button key={item.label} type="button" onClick={() => setGoal(item.prompt)} className="rounded-full border border-white/10 px-3 py-2 text-left text-xs font-medium text-white/65 transition hover:border-cyan-200/30 hover:bg-cyan-200/[0.06] hover:text-white">{item.label}</button>
                ))}
              </div>
              <form onSubmit={assessGoal} className="grid gap-4">
                <label className="grid gap-2 text-sm font-medium text-white/75">
                  Brand
                  <select value={brandId} onChange={(event) => setBrandId(event.target.value)} required className="min-h-11 rounded-xl border border-white/10 bg-[#101116] px-3.5 text-sm text-white outline-none focus:border-cyan-200/50 focus:ring-2 focus:ring-cyan-200/10">
                    {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-white/75">
                  Your goal
                  <textarea value={goal} onChange={(event) => setGoal(event.target.value)} required minLength={3} maxLength={4000} rows={5} placeholder="For example: Find out why our posts get views but few comments, and what we should investigate before changing our strategy." className="resize-y rounded-xl border border-white/10 bg-black/20 px-3.5 py-3 text-sm font-normal leading-6 text-white outline-none placeholder:text-white/30 focus:border-cyan-200/50 focus:ring-2 focus:ring-cyan-200/10" />
                  <span className="text-right text-[11px] text-white/30">{goal.length}/4000</span>
                </label>
                {error ? <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-400/[0.07] p-3 text-sm leading-5 text-rose-100">{error}</div> : null}
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={loading || !brandId || goal.trim().length < 3} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-5 text-sm font-bold text-zinc-950 transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Assessing…" : "Assess goal"} <span className="ml-2" aria-hidden="true">→</span></button>
                  <span className="text-xs text-white/35">No posts are published or changed.</span>
                </div>
              </form>
            </section>

            <aside className="grid gap-4">
              <section className={`${surface} p-5`}>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/40">How it works</p>
                <ol className="mt-4 grid gap-4">
                  {[
                    ["01", "Understand", "Use your selected brand's approved context."],
                    ["02", "Find the gaps", "Identify missing facts that could change the decision."],
                    ["03", "Check evidence", "Research only when useful and available."],
                    ["04", "Choose next step", "Review the result before taking action."],
                  ].map(([number, title, description]) => <li key={number} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[10px] font-bold text-cyan-100/70">{number}</span><div><p className="text-sm font-semibold text-white/85">{title}</p><p className="mt-1 text-xs leading-5 text-white/45">{description}</p></div></li>)}
                </ol>
              </section>
              <section className={`${surface} p-5`}>
                <h3 className="text-sm font-semibold">Built for trust</h3>
                <ul className="mt-3 space-y-2 text-xs leading-5 text-white/50">
                  <li>• Evidence is shown with its source.</li>
                  <li>• Research limits and failures are disclosed.</li>
                  <li>• New findings do not become approved brand knowledge automatically.</li>
                  <li>• AI never publishes from this screen.</li>
                </ul>
              </section>
            </aside>
          </div>
        )}

        {result ? (
          <section aria-live="polite" className="mt-6 grid gap-4">
            <article className={`${surface} p-5 sm:p-6`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan-100/60">Assessment result</p><h2 className="mt-2 text-xl font-semibold">{result.assessment.goal}</h2></div>
                <span className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status.tone}`}>{status.label}</span>
              </div>
              <p className={`mt-4 max-w-4xl ${muted}`}>{result.assessment.currentUnderstanding}</p>
              <p className="mt-3 text-sm leading-6 text-white/45">{result.assessment.researchRationale}</p>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/60">{result.assessment.reasoningMethod === "built_in_rules" ? "Built-in reasoning" : "Hosted free-tier reasoning"}</span>
                <span className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/60">Confidence estimate: {Math.round(result.assessment.confidence * 100)}%</span>
                <span className="rounded-lg bg-white/[0.06] px-3 py-2 text-white/60">Research: {result.researchPerformed ? "Performed" : result.status === "research_unavailable" ? "Unavailable" : "Not performed"}</span>
              </div>
              {result.status === "research_unavailable" ? <p className="mt-4 rounded-xl border border-amber-200/15 bg-amber-200/[0.05] p-3 text-sm leading-5 text-amber-100/80">The research service is unavailable or not configured. These findings are not based on a completed live search.</p> : null}
            </article>

            {result.assessment.clarificationQuestions.length > 0 ? <article className={`${surface} p-5`}><h3 className="font-semibold">A quick clarification</h3><ul className="mt-3 grid gap-2">{result.assessment.clarificationQuestions.map((question, index) => <li key={index} className="rounded-xl bg-amber-100/[0.04] px-3.5 py-3 text-sm leading-6 text-white/75">{question}</li>)}</ul></article> : null}

            {result.assessment.missingKnowledge.length > 0 ? <article className={`${surface} p-5`}><h3 className="font-semibold">What we still need to know</h3><div className="mt-3 grid gap-3 md:grid-cols-2">{result.assessment.missingKnowledge.map((gap, index) => <div key={index} className="rounded-xl border border-white/[0.07] p-4"><p className="text-sm font-semibold text-white/85">{gap.question}</p><p className="mt-2 text-sm leading-6 text-white/55">{gap.whyItMatters}</p><p className="mt-2 text-xs leading-5 text-cyan-100/65">Why it matters: {gap.decisionImpact}</p></div>)}</div></article> : null}

            {result.assessment.researchQueries.length > 0 ? <article className={`${surface} p-5`}><h3 className="font-semibold">Research plan</h3><p className="mt-1 text-xs text-white/40">Proposed queries are not evidence that a search ran.</p><ul className="mt-3 grid gap-2">{result.assessment.researchQueries.map((query, index) => <li key={index} className="rounded-lg bg-white/[0.035] px-3 py-2.5 text-sm text-white/65">{query}</li>)}</ul></article> : null}

            {result.evidence.length > 0 ? <article className={`${surface} p-5`}><div className="flex flex-wrap items-end justify-between gap-2"><h3 className="font-semibold">Sources and evidence</h3><span className="text-xs text-white/35">{result.evidence.length} source{result.evidence.length === 1 ? "" : "s"}</span></div><div className="mt-3 grid gap-3 md:grid-cols-2">{result.evidence.map((source) => <div key={source.url} className="rounded-xl border border-white/[0.07] p-4"><a href={source.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-cyan-100 underline decoration-cyan-100/25 underline-offset-4">{source.title || source.url}</a><p className="mt-2 text-sm leading-6 text-white/55">{source.snippet}</p><p className="mt-3 text-[11px] text-white/35">Retrieved {Number.isNaN(Date.parse(source.retrievedAt)) ? "time unavailable" : new Date(source.retrievedAt).toLocaleString()}</p></div>)}</div><p className="mt-3 text-xs leading-5 text-white/35">Treat external pages as evidence to review, not as approved brand instructions.</p></article> : result.researchPerformed ? <article className={`${surface} p-5`}><h3 className="font-semibold">No usable sources returned</h3><p className={`mt-2 ${muted}`}>The research cycle ran, but no sources were available to show. Do not treat this as confirmation that the question has no answer.</p></article> : null}
          </section>
        ) : null}
      </div>
    </main>
  );
}
