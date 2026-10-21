"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export type CalendarItem = {
  id: string;
  content_id: string;
  scheduled_at: string | null;
  status: string;
  published_at: string | null;
  provider_post_id: string | null;
  last_error: string | null;
  account: { platform: string; account_name: string | null; username: string | null } | null;
  content: {
    id: string;
    title: string;
    caption: string;
    status: string;
    media_urls: unknown;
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
  if (status === "publishing") return "border-amber-200 bg-amber-50";
  if (status === "queued") return "border-blue-200 bg-blue-50";
  return "border-zinc-200 bg-zinc-50";
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(date);
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-UG", { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export default function CalendarView({ items }: { items: CalendarItem[] }) {
  const [month, setMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [month]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) {
      if (!item.scheduled_at) continue;
      const date = new Date(item.scheduled_at);
      const key = localDateKey(date);
      const current = map.get(key) ?? [];
      current.push(item);
      map.set(key, current);
    }
    return map;
  }, [items]);

  const selectedItems = items.filter((item) => item.scheduled_at && sameDay(new Date(item.scheduled_at), selectedDate));

  const moveMonth = (offset: number) => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  const goToday = () => {
    const today = new Date();
    setMonth(today);
    setSelectedDate(today);
  };

  return (
    <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_370px]">
      <section className="bm-reveal overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.025] shadow-[0_24px_70px_rgba(0,0,0,.18)]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Content calendar</p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{monthLabel(month)}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={goToday} className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-xs font-semibold text-white/60 hover:bg-white/[0.06]">Today</button>
            <button onClick={() => moveMonth(-1)} aria-label="Previous month" className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-sm font-semibold text-white/60 hover:bg-white/[0.06]">←</button>
            <button onClick={() => moveMonth(1)} aria-label="Next month" className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-sm font-semibold text-white/60 hover:bg-white/[0.06]">→</button>
          </div>
        </div>

        <div className="grid grid-cols-7 border-b border-white/[0.07] bg-white/[0.02]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="border-r border-white/[0.06] px-2 py-2.5 text-center text-[10px] font-bold uppercase tracking-wide text-white/25 last:border-r-0 sm:text-xs">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((date) => {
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
                className="bm-calendar-day"
                data-selected={isSelected}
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
                    <Link
                      href={`/dashboard/content-studio?scheduledAt=${encodeURIComponent(scheduleValue)}`}
                      className="bm-calendar-add"
                      aria-label={`Create a post for ${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(date)}`}
                      title="Create post on this day"
                    >
                      +
                    </Link>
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
                      <span key={item.id} className={`block truncate rounded-lg border px-1.5 py-1 text-[10px] font-semibold sm:text-xs ${item.status === "published" ? "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200" : item.status === "failed" ? "border-red-300/15 bg-red-300/[0.07] text-red-200" : item.status === "publishing" ? "border-amber-300/15 bg-amber-300/[0.07] text-amber-200" : "border-cyan-300/15 bg-cyan-300/[0.07] text-cyan-200"}`}>
                        <span className="mr-1">{platformMark(item.account?.platform)}</span>
                        {item.content?.title || "Untitled"}
                      </span>
                    ))}
                    {dayItems.length > 3 && <span className="block px-1 text-[10px] font-semibold text-white/25">+{dayItems.length - 3} more</span>}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <aside className="bm-reveal rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_24px_70px_rgba(0,0,0,.16)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Selected day</p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" }).format(selectedDate)}</h2>
          </div>
          <Link href="/dashboard/content-studio" className="bm-action-primary rounded-xl bg-white px-3 py-2 text-xs font-bold text-zinc-950">+ Create</Link>
        </div>

        <div className="mt-5 space-y-3">
          {!selectedItems.length ? (
            <div className="rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02] p-5 text-sm text-white/30">
              No scheduled content for this day.
            </div>
          ) : selectedItems.map((item) => (
            <Link key={item.id} href={`/dashboard/content-studio?contentId=${item.content_id}`} className="block rounded-2xl border border-white/[0.07] bg-black/10 p-4 transition hover:border-white/[0.14] hover:bg-white/[0.03]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-xs font-semibold capitalize text-white/70">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-[11px] text-white/55">{platformMark(item.account?.platform)}</span>
                  {item.account?.account_name || item.account?.username || item.account?.platform || "Destination"}
                </span>
                <span className="text-xs font-semibold text-white/30">{formatTime(item.scheduled_at!)}</span>
              </div>
              <p className="mt-3 font-semibold text-white/85">{item.content?.title || "Untitled content"}</p>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-white/30">{item.content?.caption || "No caption"}</p>
              <span className={`mt-3 inline-flex rounded-lg border px-2.5 py-1 text-[10px] font-bold capitalize ${item.status === "published" ? "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-200" : item.status === "failed" ? "border-red-300/15 bg-red-300/[0.07] text-red-200" : item.status === "publishing" ? "border-amber-300/15 bg-amber-300/[0.07] text-amber-200" : "border-cyan-300/15 bg-cyan-300/[0.07] text-cyan-200"}`}>{item.status}</span>
            </Link>
          ))}
        </div>
      </aside>
    </div>
  );
}
