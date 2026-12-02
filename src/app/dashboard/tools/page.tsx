"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import {
  DEFAULT_TOOL_PREFERENCES,
  resolveOrderedTools,
  type ToolCategory,
  type UserToolPreferences,
} from "@/lib/workspaces/tool-registry";

const STORAGE_KEY = "arstar_tool_prefs_v1";
const CATEGORIES: readonly ("All" | ToolCategory)[] = [
  "All",
  "Create",
  "Publish & measure",
  "Grow your business",
  "Connect & configure",
];

function loadLocalPrefs(): UserToolPreferences {
  if (typeof window === "undefined") return DEFAULT_TOOL_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TOOL_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserToolPreferences>;
    return {
      pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
      hiddenIds: Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : [],
      orderIds: Array.isArray(parsed.orderIds) ? parsed.orderIds : [],
    };
  } catch {
    return DEFAULT_TOOL_PREFERENCES;
  }
}

export default function ToolsPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | ToolCategory>("All");
  const [showHidden, setShowHidden] = useState(false);
  const [customizeMode, setCustomizeMode] = useState(false);
  const [prefs, setPrefs] = useState<UserToolPreferences>(DEFAULT_TOOL_PREFERENCES);
  const [syncState, setSyncState] = useState<"idle" | "synced" | "saving">("idle");

  useEffect(() => {
    let active = true;
    const local = loadLocalPrefs();
    queueMicrotask(() => {
      if (active) setPrefs(local);
    });
    void fetch("/api/preferences", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.preferences) return;
        const p = data.preferences as {
          pinnedToolIds?: string[];
          hiddenToolIds?: string[];
          toolOrderIds?: string[];
        };
        const serverPrefs: UserToolPreferences = {
          pinnedIds: Array.isArray(p.pinnedToolIds) ? p.pinnedToolIds : local.pinnedIds,
          hiddenIds: Array.isArray(p.hiddenToolIds) ? p.hiddenToolIds : local.hiddenIds,
          orderIds: Array.isArray(p.toolOrderIds) ? p.toolOrderIds : local.orderIds,
        };
        if (
          serverPrefs.pinnedIds.length > 0 ||
          serverPrefs.hiddenIds.length > 0 ||
          serverPrefs.orderIds.length > 0
        ) {
          setPrefs(serverPrefs);
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serverPrefs));
          } catch {
            // Ignore storage write quota errors
          }
          setSyncState("synced");
        }
      })
      .catch(() => {
        // Offline/localStorage fallback preserved
      });
    return () => {
      active = false;
    };
  }, []);

  function updatePrefs(next: UserToolPreferences) {
    setPrefs(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write quota errors
    }
    setSyncState("saving");
    void fetch("/api/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pinnedToolIds: next.pinnedIds,
        hiddenToolIds: next.hiddenIds,
        toolOrderIds: next.orderIds,
      }),
    })
      .then((res) => {
        if (res.ok) setSyncState("synced");
      })
      .catch(() => {
        setSyncState("idle");
      });
  }

  function togglePin(id: string) {
    const pinnedIds = prefs.pinnedIds.includes(id)
      ? prefs.pinnedIds.filter((x) => x !== id)
      : [...prefs.pinnedIds, id];
    updatePrefs({ ...prefs, pinnedIds });
  }

  function toggleHide(id: string) {
    const hiddenIds = prefs.hiddenIds.includes(id)
      ? prefs.hiddenIds.filter((x) => x !== id)
      : [...prefs.hiddenIds, id];
    updatePrefs({ ...prefs, hiddenIds });
  }

  function moveTool(id: string, delta: -1 | 1) {
    const base = ordered.map((t) => t.id);
    const idx = base.indexOf(id);
    const swap = idx + delta;
    if (idx < 0 || swap < 0 || swap >= base.length) return;
    [base[idx], base[swap]] = [base[swap], base[idx]];
    updatePrefs({ ...prefs, orderIds: base });
  }

  const ordered = resolveOrderedTools({
    prefs,
    query,
    showHidden,
  }).filter((t) => category === "All" || t.category === category);

  const hasCustomizations =
    prefs.pinnedIds.length > 0 || prefs.hiddenIds.length > 0 || prefs.orderIds.length > 0;

  return (
    <div className="ar-launcher">
      <header className="ar-flow-heading">
        <div>
          <h1>All tools</h1>
          <p>
            Search, pin, hide, or rearrange tools.{" "}
            {syncState === "synced" ? "Synced across sessions." : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label>
            <span className="sr-only">Find a tool</span>
            <input
              className="ar-launcher-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a tool..."
            />
          </label>
          <button
            type="button"
            onClick={() => setCustomizeMode((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0F52BA] px-3 py-1.5 text-xs font-semibold text-[#0F52BA]"
          >
            <AppIcon name="sliders-horizontal" size={14} />
            {customizeMode ? "Done customizing" : "Customize tools"}
          </button>
          {prefs.hiddenIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <AppIcon name="eye" size={14} />
              {showHidden ? "Hide hidden" : `Show hidden (${prefs.hiddenIds.length})`}
            </button>
          )}
          {hasCustomizations && (
            <button
              type="button"
              onClick={() => updatePrefs(DEFAULT_TOOL_PREFERENCES)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D4A63A] px-3 py-1.5 text-xs font-semibold text-slate-900"
            >
              <AppIcon name="refresh-cw" size={14} />
              Restore defaults
            </button>
          )}
        </div>
      </header>

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Tool categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            onClick={() => setCategory(cat)}
            className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${
              category === cat
                ? "border-[#0F52BA] bg-[#0F52BA] text-white"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <p className="sr-only" role="status">
        {ordered.length} tools found
      </p>

      <div className="ar-launcher-grid">
        {ordered.map((tool) => (
          <div key={tool.id} className="ar-launcher-tile flex flex-col justify-between gap-2">
            <Link href={tool.href} className="flex items-start gap-3">
              <AppIcon name={tool.icon} size={22} />
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong>{tool.title}</strong>
                  {tool.pinned && (
                    <span className="rounded bg-[#0F52BA]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F52BA]">
                      Pinned
                    </span>
                  )}
                  {tool.hidden && (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      Hidden
                    </span>
                  )}
                </div>
                <small>{tool.description}</small>
              </div>
            </Link>
            {customizeMode && (
              <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-200 pt-2">
                <button
                  type="button"
                  onClick={() => togglePin(tool.id)}
                  className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 text-[11px] font-medium"
                >
                  <AppIcon name="pin" size={12} /> {tool.pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleHide(tool.id)}
                  className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 text-[11px] font-medium"
                >
                  <AppIcon name="eye-off" size={12} /> {tool.hidden ? "Unhide" : "Hide"}
                </button>
                <button
                  type="button"
                  onClick={() => moveTool(tool.id, -1)}
                  className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 text-[11px] font-medium"
                >
                  <AppIcon name="arrow-up" size={12} /> Up
                </button>
                <button
                  type="button"
                  onClick={() => moveTool(tool.id, 1)}
                  className="inline-flex min-h-9 items-center gap-1 rounded border border-slate-300 px-2.5 text-[11px] font-medium"
                >
                  <AppIcon name="arrow-down" size={12} /> Down
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {!ordered.length && (
        <div className="ar-flow-empty">
          <AppIcon name="layout-grid" size={28} />
          <strong>No matching tools</strong>
          <p>Try another search or restore defaults.</p>
          <button
            type="button"
            className="ar-flow-primary"
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
          >
            <AppIcon name="x" size={14} /> Clear search
          </button>
        </div>
      )}
    </div>
  );
}
