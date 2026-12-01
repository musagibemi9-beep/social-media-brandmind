"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SafeImage from "@/components/safe-image";
import SocialPlatformIcon from "@/components/social-platform-icon";
import ContentStudio from "@/app/dashboard/content-studio/studio";

export type CalendarItem = {
  id: string;
  content_id: string;
  scheduled_at: string | null;
  status: string;
  published_at: string | null;
  provider_post_id: string | null;
  last_error: string | null;
  account: { id: string; platform: string; account_name: string | null; username: string | null } | null;
  content: {
    id: string;
    title: string;
    caption: string;
    status: string;
    media_urls: unknown;
    evergreen_enabled?: boolean;
    evergreen_repeat_days?: number | null;
    evergreen_remaining_cycles?: number | null;
  } | null;
  brand: { name: string } | null;
};

function platformMark(platform?: string) {
  if (platform === "instagram") return "◎";
  if (platform === "facebook") return "f";
  if (platform === "linkedin") return "in";
  if (platform === "tiktok") return "♪";
  if (platform === "x") return "𝕏";
  if (platform === "pinterest") return "P";
  if (platform === "bluesky") return "✦";
  return "•";
}

function statusClass(status: string) {
  if (status === "published") return "border-emerald-200 bg-emerald-50";
  if (status === "failed") return "border-red-200 bg-red-50";
  if (status === "publishing" || status === "needs_review") return "border-amber-200 bg-amber-50";
  if (status === "queued") return "border-blue-200 bg-blue-50";
  return "border-zinc-200 bg-zinc-50";
}
const currentTimestampMs = () => Date.now();

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(date);
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function mediaThumbnail(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const first = value.find((entry): entry is string =>
    typeof entry === "string" && /^https:\/\//i.test(entry) &&
    /\.(?:jpe?g|png|webp|avif)(?:\?|$)/i.test(entry),
  );
  return first ?? null;
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-UG", { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export default function CalendarView({ items, brands, accounts, drafts = [] }: { items: CalendarItem[]; brands: { id: string; name: string; websiteUrl: string | null }[]; accounts: { id: string; brand_id: string; platform: string; account_name: string | null; username: string | null; status: string; provider_account_id: string;metadata?:unknown }[]; drafts?: { id: string; title: string | null; brandId: string }[] }) {
  const [month, setMonth] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<"month" | "week" | "day" | "agenda">("agenda");
  const [statusFilter, setStatusFilter] = useState<"all" | "queued" | "published" | "failed" | "publishing" | "needs_review" | "needs_attention">("queued");
  const [channelFilter, setChannelFilter] = useState("all");
  const [brandFilter,setBrandFilter]=useState("all");
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [createAt, setCreateAt] = useState<string | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueBrandId, setQueueBrandId] = useState(brands[0]?.id ?? "");
  const [queueDays, setQueueDays] = useState<number[]>([1, 3, 5]);
  const [queueTimesInput, setQueueTimesInput] = useState("09:00, 14:00");
  const [queueTimezone, setQueueTimezone] = useState("Africa/Kampala");
  const [queueCooldown, setQueueCooldown] = useState(21);
  const [queueAutoCrm, setQueueAutoCrm] = useState(true);
  const [queueNextSlot, setQueueNextSlot] = useState<string | null>(null);
  const [queueSaving, setQueueSaving] = useState(false);
  const [quickQueueAccountIds, setQuickQueueAccountIds] = useState<string[]>([]);
  const router = useRouter();
  const connectedAccounts=accounts.filter(a=>a.status==="connected"&&!(a.metadata&&typeof a.metadata==="object"&&!Array.isArray(a.metadata)&&(a.metadata as Record<string,unknown>).brandmindArchived===true));

  async function loadQueueConfig(targetBrandId: string) {
    if (!targetBrandId) return;
    try {
      const res = await fetch(`/api/publishing/queue-settings?brandId=${encodeURIComponent(targetBrandId)}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.config) {
        setQueueDays(Array.isArray(data.config.slotDays) ? data.config.slotDays : [1, 3, 5]);
        setQueueTimesInput(Array.isArray(data.config.slotTimes) ? data.config.slotTimes.join(", ") : "09:00, 15:00");
        setQueueTimezone(typeof data.config.timezone === "string" ? data.config.timezone : "Africa/Kampala");
        setQueueCooldown(Number(data.config.evergreenCooldownDays) || 21);
        setQueueAutoCrm(data.config.autoCrmFollowups !== false);
      }
      if (Array.isArray(data.nextSlots) && typeof data.nextSlots[0] === "string") setQueueNextSlot(data.nextSlots[0]);
    } catch {
      // Keep current state when offline or transient failure.
    }
  }

  async function saveQueueRules() {
    if (!queueBrandId || queueSaving) return;
    const slotTimes = queueTimesInput.split(/[\s,]+/).map((s) => s.trim()).filter((s) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s));
    if (!queueDays.length || !slotTimes.length) {
      setFeedback("Pick at least one weekday and one HH:MM slot time (e.g. 09:00).");
      return;
    }
    setQueueSaving(true);
    setFeedback("");
    try {
      const res = await fetch("/api/publishing/queue-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: queueBrandId,
          timezone: queueTimezone,
          slotDays: queueDays,
          slotTimes,
          evergreenCooldownDays: queueCooldown,
          autoCrmFollowups: queueAutoCrm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save queue rules.");
      const firstNext = Array.isArray(data.nextSlots) && typeof data.nextSlots[0] === "string" ? data.nextSlots[0] : null;
      if (firstNext) setQueueNextSlot(firstNext);
      setFeedback("Queue schedule rules saved. Next slot: " + (firstNext ? new Date(firstNext).toLocaleString() : "computed"));
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not save queue rules.");
    } finally {
      setQueueSaving(false);
    }
  }

  async function quickQueueDraft(draft: { id: string; title: string | null; brandId: string }) {
    if (busyId) return;
    const brandTargets = connectedAccounts.filter((a) => a.brand_id === draft.brandId);
    if (!brandTargets.length) {
      setFeedback("Connect a social account for that brand before queueing a draft.");
      return;
    }
    const explicitlySelected = brandTargets.filter((a) => quickQueueAccountIds.includes(a.id));
    const chosen = explicitlySelected.length
      ? explicitlySelected
      : brandTargets.length === 1
        ? brandTargets
        : [];
    if (!chosen.length) {
      setQueueBrandId(draft.brandId);
      setFeedback("Select at least one destination account above for this brand before queueing.");
      return;
    }
    const ok = window.confirm(
      `Queue "${draft.title || "Untitled draft"}" into the next open brand slot?\n\nDestinations:\n` +
      chosen.map((a) => `${a.platform.toUpperCase()} — ${a.account_name || a.username || "Account"}`).join("\n")
    );
    if (!ok) return;
    setBusyId(draft.id);
    setFeedback("");
    try {
      const res = await fetch("/api/publishing/queue-next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentId: draft.id,
          brandId: draft.brandId,
          socialAccountIds: chosen.map((a) => a.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not queue draft.");
      setFeedback(`Queued "${draft.title || "Draft"}" for ${new Date(data.scheduledAt).toLocaleString()}.`);
      router.refresh();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not queue draft.");
    } finally {
      setBusyId(null);
    }
  }

  async function stopEvergreen(item: CalendarItem) {
    if (!item.content_id || busyId) return;
    setBusyId(item.id);
    setFeedback("");
    try {
      const res = await fetch("/api/publishing/evergreen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentId: item.content_id, cancelQueuedTargets: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not pause Evergreen repeats.");
      setFeedback("Evergreen auto-repeat stopped for this post.");
      router.refresh();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not pause Evergreen repeats.");
    } finally {
      setBusyId(null);
    }
  }

  async function movePost(item: CalendarItem, date: Date) {
    if (!item.account?.id || item.status !== "queued" || busyId) return;
    if(!connectedAccounts.some(a=>a.id===item.account?.id)){setFeedback("Reconnect this destination before rescheduling.");return;}
    const current = item.scheduled_at ? new Date(item.scheduled_at) : new Date();
    const target = new Date(date);
    target.setHours(current.getHours(), current.getMinutes(), 0, 0);
    if (target.getTime() <= currentTimestampMs()) target.setHours(23, 0, 0, 0);
    if (target.getTime() <= currentTimestampMs()) { setFeedback("Choose a future day."); return; }
    setBusyId(item.id); setFeedback("");
    try {
      const response = await fetch("/api/content-targets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetId: item.id, previousScheduledAt: item.scheduled_at, contentId: item.content_id, socialAccountIds: [item.account.id], scheduledAt: target.toISOString() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not move this post.");
      setSelectedDate(date); setFeedback("Post moved."); router.refresh();
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Could not move this post."); }
    finally { setBusyId(null); }
  }

  async function removePost(item: CalendarItem) {
    if (item.status !== "queued") return;
    if (!window.confirm("Remove this scheduled post from this channel? The original post remains in your library.")) return;
    setBusyId(item.id); setFeedback("");
    try {
      const response = await fetch(`/api/content-targets?targetId=${encodeURIComponent(item.id)}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove this post.");
      setFeedback("Scheduled post removed."); router.refresh();
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Could not remove this post."); }
    finally { setBusyId(null); }
  }

  const filteredItems = useMemo(() => items.filter((item) =>
    (statusFilter === "all" || (statusFilter === "needs_attention" ? (item.status === "failed" || item.status === "needs_review") : item.status === statusFilter)) && (channelFilter === "all" || item.account?.id === channelFilter) && (brandFilter==="all"||accounts.some(a=>a.id===item.account?.id&&a.brand_id===brandFilter)),
  ), [items, statusFilter, channelFilter,brandFilter,accounts]);

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    const weekdayOffset = (first.getDay() + 6) % 7;
    start.setDate(first.getDate() - weekdayOffset);
    // Render only calendar weeks needed for the current month, rather than
    // forcing an unused sixth row and unnecessary vertical scrolling.
    const monthDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const visibleCells = Math.ceil((weekdayOffset + monthDays) / 7) * 7;
    return Array.from({ length: visibleCells }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [month]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of filteredItems) {
      if (!item.scheduled_at) continue;
      const date = new Date(item.scheduled_at);
      const key = localDateKey(date);
      const current = map.get(key) ?? [];
      current.push(item);
      map.set(key, current);
    }
    return map;
  }, [filteredItems]);

  const visibleDays = useMemo(() => {
    if (viewMode !== "week") return days;
    const start = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [days, selectedDate, viewMode]);

  const selectedItems = filteredItems.filter((item) =>
    item.scheduled_at && sameDay(new Date(item.scheduled_at), selectedDate),
  );
  const agendaEnd = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + 7);
  const agendaStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
  const agendaItems = filteredItems.filter((item) =>
    item.scheduled_at && new Date(item.scheduled_at) >= agendaStart && new Date(item.scheduled_at) < agendaEnd,
  ).sort((a, b) => new Date(a.scheduled_at!).getTime() - new Date(b.scheduled_at!).getTime());
  const visibleAgenda = viewMode === "agenda" ? agendaItems : selectedItems;

  const moveMonth = (offset: number) => {
    if (viewMode !== "month") {
      const next = new Date(selectedDate);
      next.setDate(selectedDate.getDate() + offset * (viewMode==="day"?1:7));
      setSelectedDate(next);
      setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
      return;
    }
    setMonth((current) => {
      const next = new Date(current.getFullYear(), current.getMonth() + offset, 1);
      setSelectedDate(next);
      return next;
    });
  };

  const goToday = () => {
    const today = new Date();
    setMonth(today);
    setSelectedDate(today);
  };

  const brandScopedItems = useMemo(
    () => items.filter((item) => (brandFilter === "all" || accounts.some((a) => a.id === item.account?.id && a.brand_id === brandFilter))),
    [items, brandFilter, accounts],
  );
  const queuedCount = brandScopedItems.filter((i) => i.status === "queued").length;
  const publishedCount = brandScopedItems.filter((i) => i.status === "published").length;
  const attentionCount = brandScopedItems.filter((i) => i.status === "failed" || i.status === "needs_review").length;

  function exportCalendarCsv() {
    const safeCell = (raw: string) => {
      const cleaned = raw.replace(/[\r\n]+/g, " ").trim();
      const escaped = /^[=+\-@\t]/.test(cleaned) ? `'${cleaned}` : cleaned;
      return `"${escaped.replace(/"/g, '""')}"`;
    };
    const header = ["Scheduled At", "Status", "Brand", "Channel", "Platform", "Title", "Caption", "Last Error"];
    const rows = filteredItems.map((item) => [
      safeCell(item.scheduled_at ? new Date(item.scheduled_at).toISOString() : ""),
      safeCell(item.status),
      safeCell(item.brand?.name ?? ""),
      safeCell(item.account?.account_name || item.account?.username || ""),
      safeCell(item.account?.platform ?? ""),
      safeCell(item.content?.title ?? ""),
      safeCell(item.content?.caption ?? ""),
      safeCell(item.last_error ?? ""),
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `arstarcom-schedule-${localDateKey(month)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setFeedback(`Exported ${filteredItems.length} schedule row${filteredItems.length === 1 ? "" : "s"} to CSV.`);
  }

  return (
    <div className="bm-calendar-experience bm-publishing-calendar mt-4" data-view={viewMode}>
      <div className="ar-cal-summary-strip mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs" role="region" aria-label="Publishing status summary">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setStatusFilter("queued")} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold ${statusFilter === "queued" ? "border-[#6500D4] bg-violet-50 text-[#6500D4]" : "border-slate-200 text-slate-700"}`}>
            <span>Scheduled</span> <strong>{queuedCount}</strong>
          </button>
          <button type="button" onClick={() => setStatusFilter("published")} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold ${statusFilter === "published" ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-700"}`}>
            <span>Published</span> <strong>{publishedCount}</strong>
          </button>
          <button type="button" onClick={() => setStatusFilter("needs_attention")} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold ${statusFilter === "needs_attention" || statusFilter === "failed" || statusFilter === "needs_review" ? "border-rose-500 bg-rose-50 text-rose-800" : attentionCount > 0 ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 text-slate-700"}`}>
            <span>Needs attention</span> <strong>{attentionCount}</strong>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {attentionCount > 0 && (
            <Link href="/dashboard/publishing/recovery" className="inline-flex items-center gap-1 font-semibold text-[#6500D4] underline">
              <AppIcon name="refresh-cw" size={12} /> Open recovery
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !queueOpen;
              setQueueOpen(next);
              const target = brandFilter !== "all" ? brandFilter : queueBrandId;
              if (next && target) {
                setQueueBrandId(target);
                void loadQueueConfig(target);
              }
            }}
            aria-expanded={queueOpen}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#6500D4]/30 bg-violet-50 px-2.5 py-1 font-semibold text-[#6500D4] hover:border-[#6500D4]"
          >
            <AppIcon name="zap" size={12} /> Queue rules
          </button>
          <button type="button" onClick={exportCalendarCsv} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-[#6500D4] hover:text-[#6500D4]">
            <AppIcon name="download" size={12} /> Export CSV
          </button>
        </div>
      </div>
      {queueOpen && (
        <section className="mb-4 rounded-2xl border border-violet-200 bg-white p-4 text-xs shadow-sm" aria-label="Recurring publishing queue and automation rules">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recurring Queue Schedule &amp; Automation</h2>
              <p className="text-[11px] text-slate-500">Define default slots once — 1-click &ldquo;Add to queue&rdquo; and Evergreen loops fill them automatically.</p>
            </div>
            {queueNextSlot && <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-[#6500D4]">Next slot: {new Date(queueNextSlot).toLocaleString()}</span>}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1 font-semibold text-slate-700">
              <span>Brand</span>
              <select value={queueBrandId} onChange={(e) => { setQueueBrandId(e.target.value); void loadQueueConfig(e.target.value); }} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-800">
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <div className="grid gap-1 font-semibold text-slate-700">
              <span>Active weekdays</span>
              <div className="flex flex-wrap gap-1">
                {([{ d: 1, l: "Mon" }, { d: 2, l: "Tue" }, { d: 3, l: "Wed" }, { d: 4, l: "Thu" }, { d: 5, l: "Fri" }, { d: 6, l: "Sat" }, { d: 7, l: "Sun" }] as const).map((day) => {
                  const active = queueDays.includes(day.d);
                  return (
                    <button key={day.d} type="button" onClick={() => setQueueDays((curr) => active ? curr.filter((x) => x !== day.d) : [...curr, day.d])} className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${active ? "border-[#6500D4] bg-[#6500D4] text-white" : "border-slate-200 bg-white text-slate-600"}`}>
                      {day.l}
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="grid gap-1 font-semibold text-slate-700">
              <span>Slot times (HH:MM, comma separated)</span>
              <input value={queueTimesInput} onChange={(e) => setQueueTimesInput(e.target.value)} placeholder="09:00, 14:00" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-800" />
            </label>
            <div className="grid gap-1 font-semibold text-slate-700">
              <span>Evergreen cooldown &amp; CRM loop</span>
              <div className="flex flex-wrap items-center gap-2">
                <input type="number" min={7} max={180} value={queueCooldown} onChange={(e) => setQueueCooldown(Number(e.target.value) || 21)} aria-label="Evergreen cooldown days" className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-slate-800" />
                <span className="font-normal text-slate-500">days</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-normal text-slate-700">
                  <input type="checkbox" checked={queueAutoCrm} onChange={(e) => setQueueAutoCrm(e.target.checked)} className="h-3.5 w-3.5 accent-[#6500D4]" />
                  <span>Auto CRM tasks</span>
                </label>
              </div>
            </div>
          </div>
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
            {connectedAccounts.filter((a) => a.brand_id === queueBrandId).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick-queue destination channels">
                <span className="text-[11px] font-semibold text-slate-600">Destinations for quick-queue:</span>
                {connectedAccounts.filter((a) => a.brand_id === queueBrandId).map((acc) => {
                  const selected = quickQueueAccountIds.includes(acc.id);
                  return (
                    <button key={acc.id} type="button" aria-pressed={selected} onClick={() => setQuickQueueAccountIds((curr) => selected ? curr.filter((id) => id !== acc.id) : [...curr, acc.id])} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${selected ? "border-[#6500D4] bg-[#6500D4] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-[#6500D4]"}`}>
                      <SocialPlatformIcon platform={acc.platform} size={11} />
                      <span>{acc.account_name || acc.username || acc.platform}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {drafts.filter((d) => !queueBrandId || d.brandId === queueBrandId).length > 0 && <span className="font-semibold text-slate-600">Quick-queue draft:</span>}
                {drafts.filter((d) => !queueBrandId || d.brandId === queueBrandId).slice(0, 3).map((d) => (
                  <button key={d.id} type="button" disabled={busyId === d.id} onClick={() => void quickQueueDraft(d)} className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 font-semibold text-[#6500D4] hover:border-[#6500D4] disabled:opacity-50">
                    <AppIcon name="zap" size={11} /> {busyId === d.id ? "Queuing…" : (d.title || "Untitled").slice(0, 24)}
                  </button>
                ))}
              </div>
              <button type="button" disabled={queueSaving} onClick={() => void saveQueueRules()} className="rounded-lg bg-[#6500D4] px-3 py-1.5 font-semibold text-white disabled:opacity-50">
                {queueSaving ? "Saving…" : "Save queue rules"}
              </button>
            </div>
          </div>
        </section>
      )}
      <div className="bm-calendar-toolbar" aria-label="Calendar display controls">
        <div className="bm-calendar-views" role="group" aria-label="Calendar view">
          {(["month", "week", "day", "agenda"] as const).map((mode) => (
            <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)} className="inline-flex items-center gap-1.5">
              <AppIcon name={mode === "agenda" ? "list" : mode === "day" ? "clock" : "calendar"} size={14} />
              {mode[0].toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
        {(viewMode === "agenda"||viewMode==="day") && (
          <div className="bm-agenda-navigation" role="group" aria-label="Browse schedule">
            <button type="button" onClick={() => moveMonth(-1)} aria-label={viewMode==="day"?"Previous day":"Previous seven days"} title={viewMode==="day"?"Previous day":"Previous seven days"}><AppIcon name="arrow-left" size={14}/></button>
            <button type="button" onClick={goToday} title="Jump to today">Today</button>
            <button type="button" onClick={() => moveMonth(1)} aria-label={viewMode==="day"?"Next day":"Next seven days"} title={viewMode==="day"?"Next day":"Next seven days"}><AppIcon name="arrow-right" size={14}/></button>
          </div>
        )}
        <label className="bm-calendar-status-filter">Brand<select value={brandFilter} onChange={event=>{setBrandFilter(event.target.value);setChannelFilter("all");}} aria-label="Filter calendar by brand"><option value="all">All brands</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label className="bm-calendar-status-filter">Channel
          <select value={channelFilter} onChange={(event) => setChannelFilter(event.target.value)} aria-label="Filter calendar by social account">
            <option value="all">All channels</option>{accounts.filter(a=>brandFilter==="all"||a.brand_id===brandFilter).map(account=><option key={account.id} value={account.id}>{account.account_name || account.username || account.platform} · {account.platform}</option>)}
          </select>
        </label>
        <label className="bm-calendar-status-filter">Status
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} aria-label="Filter calendar by publishing status">
            <option value="all">All posts</option><option value="queued">Scheduled</option>
            <option value="published">Published</option><option value="needs_attention">Needs attention</option><option value="failed">Failed</option><option value="publishing">Publishing</option><option value="needs_review">Needs review</option>
          </select>
        </label>
        <button type="button" className="bm-calendar-reset inline-flex items-center gap-1" onClick={()=>{setBrandFilter("all");setChannelFilter("all");setStatusFilter("all");}}><AppIcon name="x" size={13}/> Clear filters</button><small className="bm-calendar-local-time">Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
      </div>
    <div className="bm-calendar-layout mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_370px]">
      {viewMode !== "agenda" && viewMode!=="day" && <section className="bm-calendar-panel bm-calendar-month-panel bm-reveal overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.025] shadow-[0_24px_70px_rgba(0,0,0,.18)]">
        <div className="bm-calendar-month-heading flex flex-col justify-between gap-4 border-b border-white/[0.07] p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600">Publishing schedule</p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{viewMode === "month" ? monthLabel(month) : `Week of ${new Intl.DateTimeFormat("en-UG", { month: "short", day: "numeric" }).format(visibleDays[0])}`}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={goToday} className="bm-calendar-nav-button rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-xs font-semibold hover:bg-white/[0.06]" title="Jump to today">Today</button>
            <button onClick={() => moveMonth(-1)} aria-label={viewMode === "month" ? "Previous month" : "Previous week"} title={viewMode === "month" ? "Previous month" : "Previous week"} className="bm-calendar-nav-button inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-sm font-semibold hover:bg-white/[0.06]"><AppIcon name="arrow-left" size={15}/></button>
            <button onClick={() => moveMonth(1)} aria-label={viewMode === "month" ? "Next month" : "Next week"} title={viewMode === "month" ? "Next month" : "Next week"} className="bm-calendar-nav-button inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-sm font-semibold text-white/60 hover:bg-white/[0.06]"><AppIcon name="arrow-right" size={15}/></button>
          </div>
        </div>

        <div className="bm-calendar-weekdays grid grid-cols-7 border-b border-white/[0.07] bg-white/[0.02]">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <div key={day} className="bm-calendar-weekday border-r border-white/[0.06] px-2 py-2.5 text-center text-[10px] font-bold uppercase tracking-wide last:border-r-0 sm:text-xs">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 bm-calendar-day-grid">
          {visibleDays.map((date) => {
            const key = localDateKey(date);
            const dayItems = itemsByDay.get(key) ?? [];
            const inMonth = date.getMonth() === month.getMonth();
            const isSelected = sameDay(date, selectedDate);
            const isToday = sameDay(date, new Date());

            const scheduleDate = new Date(date);
            const now = new Date();
            if (sameDay(scheduleDate, now)) {
              scheduleDate.setHours(now.getHours() + 1, 0, 0, 0);
            } else {
              scheduleDate.setHours(10, 0, 0, 0);
            }
            const scheduleValue = `${scheduleDate.getFullYear()}-${String(scheduleDate.getMonth() + 1).padStart(2, "0")}-${String(scheduleDate.getDate()).padStart(2, "0")}T${String(scheduleDate.getHours()).padStart(2, "0")}:${String(scheduleDate.getMinutes()).padStart(2, "0")}`;

            return (
              <div
                key={key}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const draggedId = event.dataTransfer.getData("text/brandmind-target");
                  const draggedItem = items.find((item) => item.id === draggedId);
                  if (draggedItem) void movePost(draggedItem, date);
                }}
                className="bm-calendar-day"
                data-count={dayItems.length}
                data-selected={isSelected}
                data-today={isToday}
                aria-label={`${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(date)}`}
              >
                <div className="flex items-start justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    aria-label={`Show posts for ${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(date)}`}
                    className={`bm-calendar-day-number ${isToday ? "bg-white text-zinc-950" : inMonth ? "text-white/65" : "text-white/20"}`}
                  >
                    {date.getDate()}
                  </button>
                  {date >= new Date(now.getFullYear(), now.getMonth(), now.getDate()) ? (
                    <button
                      type="button"
                      onClick={() => setCreateAt(scheduleValue)}
                      className="bm-calendar-add inline-flex items-center justify-center"
                      aria-label={`Create a post for ${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(date)}`}
                      title="Create post on this day"
                    >
                      <AppIcon name="plus" size={12} />
                    </button>
                  ) : (
                    <span className="bm-calendar-add cursor-not-allowed opacity-0" aria-hidden="true">+</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDate(date)}
                  aria-label={`View ${dayItems.length} scheduled post${dayItems.length === 1 ? "" : "s"}`}
                  className="mt-1 block w-full text-left"
                >
                  <span className="block space-y-1">
                    {dayItems.slice(0, 3).map((item) => (
                      <span key={item.id} draggable={item.status === "queued"} onDragStart={(event) => { event.dataTransfer.setData("text/brandmind-target", item.id); event.dataTransfer.effectAllowed = "move"; }} title={`${item.content?.title || "Untitled"} · ${item.scheduled_at ? formatTime(item.scheduled_at) : ""} · ${item.status === "queued" ? "Scheduled" : item.status === "needs_review" ? "Needs verification" : item.status}`} data-publishing-status={item.status} className={`bm-calendar-post-chip block truncate rounded-lg border px-1.5 py-1 text-[10px] font-semibold sm:text-xs ${item.status === "published" ? "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200" : item.status === "failed" ? "border-red-300/15 bg-red-300/[0.07] text-red-200" : item.status === "publishing" || item.status === "needs_review" ? "border-amber-300/15 bg-amber-300/[0.07] text-amber-200" : "border-cyan-300/15 bg-cyan-300/[0.07] text-cyan-200"}`}>
                        <span className="mr-1 inline-flex align-middle"><SocialPlatformIcon platform={item.account?.platform || ""} size={12} /></span>
                        {mediaThumbnail(item.content?.media_urls) ? <SafeImage src={mediaThumbnail(item.content?.media_urls)!} alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer" className="bm-calendar-chip-thumb mr-1 inline-block h-5 w-5 rounded align-middle object-contain" fallback={null} /> : null}
                        <span className="bm-calendar-chip-time">{item.scheduled_at ? formatTime(item.scheduled_at) : ""}</span> {item.content?.title || "Untitled"}
                      </span>
                    ))}
                    {dayItems.length > 3 && <span className="bm-calendar-more-count block px-1 text-[10px] font-semibold">+{dayItems.length - 3} more</span>}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>}

      <aside className="bm-calendar-panel bm-calendar-agenda bm-reveal rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_24px_70px_rgba(0,0,0,.16)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600">Daily schedule</p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{viewMode === "agenda" ? `Agenda · ${new Intl.DateTimeFormat("en-UG", { month: "short", day: "numeric" }).format(selectedDate)} – ${new Intl.DateTimeFormat("en-UG", { month: "short", day: "numeric" }).format(new Date(agendaEnd.getTime() - 86400000))}` : new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" }).format(selectedDate)}</h2>
          </div>
          <button type="button" onClick={() => { const next = new Date(selectedDate); const now = new Date(); next.setHours(sameDay(next, now) ? now.getHours() + 1 : 10, 0, 0, 0); setCreateAt(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}T${String(next.getHours()).padStart(2, "0")}:${String(next.getMinutes()).padStart(2, "0")}`); }} className="bm-action-primary inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-zinc-950" title="Schedule a new post"><AppIcon name="plus" size={14}/> Create</button>
        </div>

        {feedback && <p aria-live="polite" className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-800">{feedback}</p>}
        <div className="mt-5 space-y-3">
          {!visibleAgenda.length ? (
            <div className="rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02] p-5 text-sm text-white/30">
              {viewMode === "agenda" ? "No posts in the next seven days." : "No posts for this day."}
            </div>
          ) : visibleAgenda.map((item) => (
            <article key={item.id} draggable={item.status === "queued"} onDragStart={(event) => { event.dataTransfer.setData("text/brandmind-target", item.id); event.dataTransfer.effectAllowed = "move"; }} data-publishing-status={item.status} className="bm-calendar-agenda-row group rounded-2xl border border-white/[0.07] bg-black/10 p-4 transition hover:border-violet-200/70 hover:shadow-md">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-xs font-semibold capitalize text-white/70">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[11px] text-white/55"><SocialPlatformIcon platform={item.account?.platform || ""} size={15} /></span>
                  <span className="truncate">{item.account?.account_name || item.account?.username || item.account?.platform || "Destination"}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-white/30">{item.scheduled_at ? formatTime(item.scheduled_at) : "Unscheduled"}</span>
              </div>
              {viewMode === "agenda" && <p className="bm-agenda-item-date">{new Intl.DateTimeFormat("en-UG", { month: "short", day: "numeric", weekday: "short" }).format(new Date(item.scheduled_at!))} · {item.brand?.name ?? "Brand"}</p>}
              <div className="mt-3 flex min-w-0 items-center gap-3">
                {mediaThumbnail(item.content?.media_urls) ? <SafeImage src={mediaThumbnail(item.content?.media_urls)!} alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer" className="bm-calendar-agenda-thumb h-16 w-16 shrink-0 rounded-xl object-contain" fallback={null} /> : null}
                <p className="min-w-0 font-semibold text-white/85">{item.content?.title || "Untitled content"}</p>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-white/30">{item.content?.caption || "No caption"}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`inline-flex rounded-lg border px-2.5 py-1 text-[10px] font-bold capitalize ${item.status === "published" ? "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200" : item.status === "failed" ? "border-red-300/15 bg-red-300/[0.07] text-red-200" : item.status === "publishing" || item.status === "needs_review" ? "border-amber-300/15 bg-amber-300/[0.07] text-amber-200" : "border-cyan-300/15 bg-cyan-300/[0.07] text-cyan-200"}`}>{item.status === "published" ? "Provider accepted" : item.status === "queued" ? "Scheduled" : item.status === "needs_review" ? "Needs verification" : item.status}</span>
                  {item.content?.evergreen_enabled && (item.content.evergreen_remaining_cycles ?? 0) > 0 && (
                    <span className="inline-flex rounded-lg border border-violet-300/20 bg-violet-400/10 px-2 py-1 text-[10px] font-semibold text-violet-200">
                      Evergreen · {item.content.evergreen_remaining_cycles}× every {item.content.evergreen_repeat_days ?? 21}d
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {item.content?.evergreen_enabled && (
                    <button type="button" disabled={busyId === item.id} onClick={() => void stopEvergreen(item)} className="rounded-lg border border-amber-300/30 px-2.5 py-1.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-400/10 disabled:opacity-50">
                      Stop repeats
                    </button>
                  )}
                  <Link href={`/dashboard/content-studio?contentId=${item.content_id}`} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white/60 hover:bg-white/5">Edit</Link>
                  {item.status === "queued" && <button type="button" disabled={busyId === item.id} onClick={() => void removePost(item)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-[10px] font-semibold text-red-600 disabled:opacity-50">{busyId === item.id ? "…" : "Remove"}</button>}
                </div>
              </div>
            </article>
          ))}
        </div>
      </aside>
      </div>
      {createAt && <ContentStudio brands={brands} accounts={connectedAccounts} initialBrandId={brandFilter==="all"?undefined:brandFilter} initialScheduledAt={createAt} onClose={() => { setCreateAt(null); router.refresh(); }} />}
    </div>
  );
}
