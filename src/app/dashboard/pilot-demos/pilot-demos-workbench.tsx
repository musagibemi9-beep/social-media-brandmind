"use client";

import { useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import type { SyntheticPilotWorkflow } from "@/lib/pilot/synthetic-demos";
import { simulateStepProgression } from "@/lib/pilot/synthetic-demos";

const STATUS_LABEL: Record<string, string> = {
  passed: "Passed",
  blocked_as_designed: "Safely blocked",
  attention_raised: "Exception raised",
  resolved: "Resolved",
};

export default function PilotDemosWorkbench({
  workflows,
}: {
  workflows: SyntheticPilotWorkflow[];
}) {
  const [selectedId, setSelectedId] = useState(workflows[0]?.id ?? "ideation-brand-brain-publish");
  const [stepByWorkflow, setStepByWorkflow] = useState<Record<string, number>>({});

  const activeWorkflow = workflows.find((w) => w.id === selectedId) ?? workflows[0];
  if (!activeWorkflow) return null;

  const currentStepNum = stepByWorkflow[activeWorkflow.id] ?? 1;
  const { activeStep, completedCount, isComplete } = simulateStepProgression(activeWorkflow, currentStepNum);

  const setStep = (next: number) => {
    setStepByWorkflow((prev) => ({
      ...prev,
      [activeWorkflow.id]: Math.max(1, Math.min(activeWorkflow.steps.length, next)),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Pilot workflows">
        {workflows.map((wf) => {
          const active = wf.id === activeWorkflow.id;
          return (
            <button
              key={wf.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(wf.id)}
              className={
                "inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold " +
                (active ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "")
              }
              style={active ? undefined : { borderColor: "var(--ar-ui-line)", background: "var(--ar-ui-panel)", color: "var(--ar-ui-ink)" }}
            >
              <AppIcon name="layout-grid" size={14} />
              <span>{wf.code}</span>
            </button>
          );
        })}
      </div>

      <section
        className="rounded-xl border p-4 sm:p-5"
        style={{ borderColor: "var(--ar-ui-line)", background: "var(--ar-ui-panel)", color: "var(--ar-ui-ink)" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ borderColor: "var(--ar-ui-line)", color: "var(--ar-ui-muted)" }}>
              Synthetic simulation · read-only
            </span>
            <h2 className="mt-2 text-lg font-semibold">{activeWorkflow.title}</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--ar-ui-muted)" }}>
              {activeWorkflow.personaName} · {activeWorkflow.personaContext}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={completedCount <= 1}
              onClick={() => setStep(completedCount - 1)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
              style={{ borderColor: "var(--ar-ui-line)", color: "var(--ar-ui-ink)" }}
            >
              <AppIcon name="arrow-left" size={14} /> Previous
            </button>
            <button
              type="button"
              onClick={() => setStep(isComplete ? 1 : completedCount + 1)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F52BA] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <AppIcon name="play" size={14} /> {isComplete ? "Restart flow" : "Next step"}
            </button>
          </div>
        </div>

        <ol className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {activeWorkflow.steps.map((step) => {
            const current = step.stepNumber === activeStep.stepNumber;
            const visited = step.stepNumber <= completedCount;
            return (
              <li
                key={step.stepNumber}
                className={
                  "flex flex-col justify-between gap-2 rounded-lg border p-2.5 text-xs transition " +
                  (current ? "border-[#0F52BA] ring-1 ring-[#0F52BA]" : visited ? "" : "opacity-70")
                }
                style={{ borderColor: current ? "#0F52BA" : "var(--ar-ui-line)", background: "var(--ar-ui-bg, transparent)" }}
              >
                <div>
                  <div className="font-semibold">Step {step.stepNumber} · {step.actor}</div>
                  <div className="mt-0.5 line-clamp-2" style={{ color: "var(--ar-ui-muted)" }}>{step.title}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(step.stepNumber)}
                  aria-current={current ? "step" : undefined}
                  className={
                    "inline-flex min-h-10 w-full items-center justify-center rounded-md border px-2 py-1 text-xs font-semibold " +
                    (current ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "")
                  }
                  style={current ? undefined : { borderColor: "var(--ar-ui-line)", color: "var(--ar-ui-ink)" }}
                >
                  {current ? "Active step" : `Step ${step.stepNumber}`}
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 rounded-lg border p-4" style={{ borderColor: "var(--ar-ui-line)" }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Step {activeStep.stepNumber}: {activeStep.title}
            </h3>
            <span className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ borderColor: "var(--ar-ui-line)", color: "var(--ar-ui-muted)" }}>
              {activeStep.moduleLabel} · {STATUS_LABEL[activeStep.status] ?? activeStep.status}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--ar-ui-muted)" }}>
            {activeStep.summary}
          </p>

          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-md border p-3 text-xs" style={{ borderColor: "var(--ar-ui-line)" }}>
              <div className="mb-1.5 font-semibold">Input state</div>
              <dl className="space-y-1">
                {Object.entries(activeStep.inputPreview).map(([key, val]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <dt style={{ color: "var(--ar-ui-muted)" }}>{key}</dt>
                    <dd className="text-right font-mono">{String(val)}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rounded-md border p-3 text-xs" style={{ borderColor: "var(--ar-ui-line)" }}>
              <div className="mb-1.5 font-semibold">Guard &amp; system output</div>
              <dl className="space-y-1">
                {Object.entries(activeStep.outputPreview).map(([key, val]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <dt style={{ color: "var(--ar-ui-muted)" }}>{key}</dt>
                    <dd className="text-right font-mono">{String(val)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--ar-ui-muted)" }}>
          <span>Outcome: {activeWorkflow.outcomeSummary}</span>
          <Link href="/dashboard/integrations" className="font-semibold underline" style={{ color: "var(--ar-ui-link)" }}>
            View live integration readiness
          </Link>
        </div>
      </section>
    </div>
  );
}
