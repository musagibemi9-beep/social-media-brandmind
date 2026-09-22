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
      const key = date.toISOString().slice(0, 10);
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
    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-zinc-200 p-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Content calendar</p>
            <h2 className="mt-1 text-xl font-bold">{monthLabel(month)}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={goToday} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold hover:bg-zinc-50">Today</button>
            <button onClick={() => moveMonth(-1)} aria-label="Previous month" className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold hover:bg-zinc-50">←</button>
            <button onClick={() => moveMonth(1)} aria-label="Next month" className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold hover:bg-zinc-50">→</button>
          </div>
        </div>

        <div className="grid grid-cols-7 border-b border-zinc-200 bg-zinc-50">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="border-r border-zinc-200 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wide text-zinc-400 last:border-r-0 sm:text-xs">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((date) => {
            const key = date.toISOString().slice(0, 10);
            const dayItems = itemsByDay.get(key) ?? [];
            const inMonth = date.getMonth() === month.getMonth();
            const isSelected = sameDay(date, selectedDate);
            const isToday = sameDay(date, new Date());

            return (
              <button
                type="button"
                key={key}
                onClick={() => setSelectedDate(date)}
                className={`min-h-28 border-b border-r border-zinc-200 p-2 text-left align-top transition last:border-r-0 hover:bg-zinc-50 sm:min-h-32 ${isSelected ? "bg-zinc-50 ring-2 ring-inset ring-zinc-900" : ""}`}
              >
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${isToday ? "bg-zinc-900 text-white" : inMonth ? "text-zinc-900" : "text-zinc-300"}`}>
                  {date.getDate()}
                </span>
                <span className="mt-1 block space-y-1">
                  {dayItems.slice(0, 3).map((item) => (
                    <span key={item.id} className={`block truncate rounded-md border px-1.5 py-1 text-[10px] font-semibold sm:text-xs ${statusClass(item.status)}`}>
                      <span className="mr-1">{platformMark(item.account?.platform)}</span>
                      {item.content?.title || "Untitled"}
                    </span>
                  ))}
                  {dayItems.length > 3 && <span className="block px-1 text-[10px] font-semibold text-zinc-500">+{dayItems.length - 3} more</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <aside className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-400">Selected day</p>
            <h2 className="mt-1 text-xl font-bold">{new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" }).format(selectedDate)}</h2>
          </div>
          <Link href="/dashboard/content-studio" className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-bold text-white">+ Create</Link>
        </div>

        <div className="mt-5 space-y-3">
          {!selectedItems.length ? (
            <div className="rounded-xl bg-zinc-50 p-5 text-sm text-zinc-500">
              No scheduled content for this day.
            </div>
          ) : selectedItems.map((item) => (
            <Link key={item.id} href={`/dashboard/content-studio?contentId=${item.content_id}`} className="block rounded-xl border border-zinc-200 p-4 hover:border-zinc-400">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-xs font-bold capitalize">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-100 text-[11px]">{platformMark(item.account?.platform)}</span>
                  {item.account?.account_name || item.account?.username || item.account?.platform || "Destination"}
                </span>
                <span className="text-xs font-semibold text-zinc-500">{formatTime(item.scheduled_at!)}</span>
              </div>
              <p className="mt-3 font-semibold">{item.content?.title || "Untitled content"}</p>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{item.content?.caption || "No caption"}</p>
              <span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${statusClass(item.status)}`}>{item.status}</span>
            </Link>
          ))}
        </div>
      </aside>
    </div>
  );
}
