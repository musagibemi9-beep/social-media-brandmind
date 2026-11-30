"use client";

import { useState } from "react";
import AppIcon from "@/components/app-icon";
import type { AssistantRunSummary } from "@/lib/ai/assistant-governance";

const ACTIONS = [
  { value: "prepare_campaign_brief", label: "Prepare campaign brief (auto-approved)", scopes: ["read", "write:drafts"] },
  { value: "schedule_post", label: "Plan scheduled post (requires approval)", scopes: ["read", "write:drafts", "publish:schedule"] },
  { value: "publish_post", label: "Publish checkpoint (requires approval)", scopes: ["read", "publish:now"] },
] as const;

export default function AssistantOrchestrator({
  workspaceId,
  initialRuns,
}: {
  workspaceId: string;
  initialRuns: AssistantRunSummary[];
}) {
  const [runs, setRuns] = useState<AssistantRunSummary[]>(initialRuns);
  const [actionName, setActionName] = useState<string>(ACTIONS[0].value);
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
          actionName: preset.value,
          objective,
          scopes: [...preset.scopes],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to create run plan.");
      setObjective("");
      setStatusMsg(
        data.run?.status === "awaiting_approval"
          ? "Plan created — awaiting your explicit approval."
          : "Plan verified and completed.",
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
      setStatusMsg(`Run ${mode} recorded.`);
      await refreshRuns();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Run action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={createPlan} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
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
        <input
          type="text"
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          minLength={5}
          maxLength={240}
          required
          placeholder="Describe workflow goal (e.g. Launch Q4 brand announcement)"
          className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 sm:col-span-2"
        />
        <div>
          <button
            type="submit"
            disabled={busy || objective.trim().length < 5}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0F52BA] px-4 text-xs font-semibold text-white disabled:opacity-50"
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
          {runs.map((run) => (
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
                        <AppIcon name="check" size={12} /> Approve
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
                      className="inline-flex min-h-9 items-center gap-1 rounded border border-[#0F52BA] px-2.5 font-semibold text-[#0F52BA]"
                    >
                      <AppIcon name="refresh-cw" size={12} /> Retry
                    </button>
                  )}
                </div>
              </div>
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
          ))}
        </div>
      )}
    </div>
  );
}
