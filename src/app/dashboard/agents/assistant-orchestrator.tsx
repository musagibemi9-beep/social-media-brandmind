"use client";

import Link from "next/link";
import { useState } from "react";
import AppIcon from "@/components/app-icon";
import type { AssistantRunSummary } from "@/lib/ai/assistant-governance";

const ACTIONS = [
  {
    value: "inspect_brand_context",
    label: "Inspect brand context (auto-executes read)",
    scopes: ["brandmind:read"],
  },
  {
    value: "prepare_campaign_brief",
    label: "Prepare campaign board (requires approval)",
    scopes: ["brandmind:read", "brandmind:write"],
  },
  {
    value: "create_content_draft",
    label: "Create content draft (requires approval)",
    scopes: ["brandmind:read", "brandmind:write"],
  },
  {
    value: "schedule_post",
    label: "Queue scheduled post (requires approval + entitlement)",
    scopes: ["brandmind:read", "brandmind:write", "brandmind:schedule"],
  },
  {
    value: "publish_post",
    label: "Prepare unpublished publishing draft (requires approval + MFA)",
    scopes: ["brandmind:read", "brandmind:publish"],
  },
] as const;

const RECIPES = [
  {
    label: "Audit brand readiness",
    actionName: "inspect_brand_context",
    objective: "Verify brand voice, active knowledge base, and identity context",
  },
  {
    label: "Plan product launch",
    actionName: "prepare_campaign_brief",
    objective: "Create a structured multi-channel product launch campaign board",
  },
  {
    label: "Draft weekly tip post",
    actionName: "create_content_draft",
    objective: "Draft an educational social post sharing practical customer value",
  },
  {
    label: "Prepare draft checkpoint",
    actionName: "publish_post",
    objective: "Prepare an unpublished social post checkpoint for final review",
  },
] as const;

export default function AssistantOrchestrator({
  workspaceId,
  brands = [],
  initialRuns,
}: {
  workspaceId: string;
  brands?: Array<{ id: string; name: string }>;
  initialRuns: AssistantRunSummary[];
}) {
  const [runs, setRuns] = useState<AssistantRunSummary[]>(initialRuns);
  const [actionName, setActionName] = useState<string>(ACTIONS[0].value);
  const [brandId, setBrandId] = useState<string>(brands[0]?.id ?? "");
  const [objective, setObjective] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  async function refreshRuns() {
    const res = await fetch(`/api/assistant/runs?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setRuns(Array.isArray(data.runs) ? data.runs : []);
    }
  }

  async function createPlan(e: React.FormEvent) {
    e.preventDefault();
    if (busy || objective.trim().length < 5) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const preset = ACTIONS.find((a) => a.value === actionName) ?? ACTIONS[0];
      const res = await fetch("/api/assistant/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "plan",
          workspaceId,
          brandId: brandId || undefined,
          actionName: preset.value,
          objective,
          scopes: [...preset.scopes],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to create run plan.");
      setObjective("");
      const verifiedSummary =
        typeof data.run?.verification_evidence?.summary === "string"
          ? data.run.verification_evidence.summary
          : null;
      setStatusMsg(
        data.run?.status === "awaiting_approval"
          ? "Plan authorized and awaiting your explicit approval before execution."
          : data.run?.status === "completed"
            ? verifiedSummary || "Workflow executed and verified."
            : data.run?.error_message || "Workflow failed verification.",
      );
      await refreshRuns();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Plan creation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runTransition(runId: string, mode: "approve" | "cancel" | "retry") {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await fetch("/api/assistant/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, workspaceId, runId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update run.");
      if (data.run?.status === "failed") {
        setErrorMsg(data.run.error_message || "Execution failed verification.");
      } else {
        const verifiedSummary =
          typeof data.run?.verification_evidence?.summary === "string"
            ? data.run.verification_evidence.summary
            : `Run ${mode} executed and verified.`;
        setStatusMsg(verifiedSummary);
      }
      await refreshRuns();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Run action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5" aria-label="Quick workflow recipes">
        <span className="text-[11px] font-semibold text-slate-600">Quick recipes:</span>
        {RECIPES.map((r) => (
          <button
            key={r.label}
            type="button"
            disabled={busy}
            onClick={() => {
              const bName = brands.find((b) => b.id === brandId)?.name;
              setActionName(r.actionName);
              setObjective(bName ? `${r.objective} for ${bName}` : r.objective);
            }}
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#6500D4] hover:text-[#6500D4]"
          >
            <AppIcon name="sparkles" size={11} /> {r.label}
          </button>
        ))}
      </div>
      <form onSubmit={createPlan} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <select
          aria-label="Assistant task type"
          value={actionName}
          onChange={(e) => setActionName(e.target.value)}
          className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900"
        >
          {ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
        {brands.length > 0 && (
          <select
            aria-label="Target brand"
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900"
          >
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <input
          type="text"
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          minLength={5}
          maxLength={240}
          required
          placeholder="Describe workflow goal (e.g. Launch Q4 brand announcement)"
          className={`min-h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 ${brands.length > 0 ? "sm:col-span-2" : "sm:col-span-3"}`}
        />
        <div>
          <button
            type="submit"
            disabled={busy || objective.trim().length < 5}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#6500D4] px-4 text-xs font-semibold text-white hover:bg-[#5200AA] disabled:opacity-50"
          >
            <AppIcon name="sparkles" size={13} /> Plan workflow
          </button>
        </div>
      </form>

      {errorMsg && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">{errorMsg}</p>}
      {statusMsg && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{statusMsg}</p>}

      {runs.length === 0 ? (
        <p className="text-xs text-slate-600">No assistant or MCP tool executions recorded yet.</p>
      ) : (
        <div className="grid gap-2">
          {runs.map((run) => {
            const ev =
              run.verification_evidence && typeof run.verification_evidence === "object"
                ? (run.verification_evidence as Record<string, unknown>)
                : null;
            const details =
              ev?.details && typeof ev.details === "object"
                ? (ev.details as Record<string, unknown>)
                : null;
            const contentId = typeof details?.contentId === "string" ? details.contentId : null;
            const boardId = typeof details?.boardId === "string" ? details.boardId : null;
            const entityType = typeof ev?.entityType === "string" ? ev.entityType : null;

            return (
              <article key={run.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>{run.action_name}</strong>
                    <small className="ml-2 text-slate-500">
                      {run.assistant_name} · {run.scopes_used.join(", ") || "no scopes"}
                    </small>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        run.status === "completed"
                          ? "bg-emerald-50 text-emerald-800"
                          : run.status === "awaiting_approval" || run.status === "planned"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-rose-50 text-rose-800"
                      }`}
                    >
                      {run.status.replace("_", " ")}
                    </span>
                    {(run.status === "awaiting_approval" || run.status === "planned") && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runTransition(run.id, "approve")}
                          className="inline-flex min-h-9 items-center gap-1 rounded bg-[#187348] px-2.5 font-semibold text-white"
                        >
                          <AppIcon name="check" size={12} /> Approve &amp; execute
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runTransition(run.id, "cancel")}
                          className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 font-semibold text-slate-700"
                        >
                          <AppIcon name="x" size={12} /> Cancel
                        </button>
                      </>
                    )}
                    {run.status === "failed" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runTransition(run.id, "retry")}
                        className="inline-flex min-h-9 items-center gap-1 rounded border border-[#6500D4] px-2.5 font-semibold text-[#6500D4]"
                      >
                        <AppIcon name="refresh-cw" size={12} /> Retry
                      </button>
                    )}
                  </div>
                </div>
                {typeof ev?.summary === "string" && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1.5 text-[11px] text-slate-700">
                    <span>
                      <strong>{entityType === "publishing_checkpoint" ? "Draft checkpoint:" : "Verified result:"}</strong>{" "}
                      {ev.summary}
                      {entityType === "publishing_checkpoint" && " (Unpublished — review & publish in Content Studio.)"}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {contentId && (
                        <Link
                          href={`/dashboard/content-studio?contentId=${encodeURIComponent(contentId)}`}
                          className="font-semibold text-[#6500D4] hover:underline"
                        >
                          Open in Content Studio
                        </Link>
                      )}
                      {boardId && (
                        <Link
                          href={`/ideation-studio?${run.brand_id ? `brandId=${encodeURIComponent(run.brand_id)}&` : ""}boardId=${encodeURIComponent(boardId)}`}
                          className="font-semibold text-[#6500D4] hover:underline"
                        >
                          Open in Plan Studio
                        </Link>
                      )}
                    </div>
                  </div>
                )}
                {Array.isArray(run.plan_steps) && run.plan_steps.length > 0 && (
                  <ol className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                    {run.plan_steps.map((s) => (
                      <li key={s.step}>
                        Step {s.step}: {s.title} ({s.status})
                      </li>
                    ))}
                  </ol>
                )}
                {run.error_message && <p className="mt-1 text-rose-700">{run.error_message}</p>}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
