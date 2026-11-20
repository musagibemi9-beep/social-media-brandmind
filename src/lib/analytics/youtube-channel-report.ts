import "server-only";

export type YouTubeDailyRow = {
  day: string;
  views: number;
  estimatedMinutesWatched: number;
  subscribersGained: number;
  subscribersLost: number;
};
export type YouTubeReportResult =
  | { ok: true; rows: YouTubeDailyRow[]; startDate: string; endDate: string }
  | { ok: false; reason: "permission" | "provider" | "unavailable"; message: string };

export const YOUTUBE_ANALYTICS_SCOPE = "https://www.googleapis.com/auth/yt-analytics.readonly";

// Use a completed date range: Google's analytics API may not have data for today.
export function youtubeReportDateRange(today = new Date()): { startDate: string; endDate: string } {
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 27);
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

function nonNegative(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function normalizeYouTubeAnalyticsRows(payload: unknown): YouTubeDailyRow[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const response = payload as {columnHeaders?: Array<{name?:string}>; rows?: unknown[][]};
  const names = (response.columnHeaders ?? []).map(item => item.name);
  const dateIndex = names.indexOf("day");
  const required = ["views", "estimatedMinutesWatched", "subscribersGained", "subscribersLost"];
  if (dateIndex < 0 || required.some(name => names.indexOf(name) < 0)) {
    throw new Error("YouTube returned unexpected analytics columns.");
  }
  return (Array.isArray(response.rows) ? response.rows : []).flatMap(values => {
    if (!Array.isArray(values)) return [];
    const day = values[dateIndex];
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    return [{
      day,
      views: nonNegative(values[names.indexOf("views")]),
      estimatedMinutesWatched: nonNegative(values[names.indexOf("estimatedMinutesWatched")]),
      subscribersGained: nonNegative(values[names.indexOf("subscribersGained")]),
      subscribersLost: nonNegative(values[names.indexOf("subscribersLost")]),
    }];
  });
}

export async function fetchYouTubeChannelReport(token: string, channelId: string): Promise<YouTubeReportResult> {
  const {startDate,endDate} = youtubeReportDateRange();
  if (!/^UC[A-Za-z0-9_-]{20,}$/.test(channelId)) {
    return {ok:false,reason:"unavailable",message:"The connected YouTube channel identifier is invalid. Reconnect the channel."};
  }
  const url = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
  url.searchParams.set("ids","channel==MINE");
  url.searchParams.set("startDate",startDate);
  url.searchParams.set("endDate",endDate);
  url.searchParams.set("dimensions","day");
  url.searchParams.set("metrics","views,estimatedMinutesWatched,subscribersGained,subscribersLost");
  url.searchParams.set("sort","day");
  try {
    // Confirm the token belongs to the connected channel; not simply an arbitrary Google account.
    const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=id&mine=true", {
      headers: {Authorization:"Bearer "+token}, cache:"no-store",signal:AbortSignal.timeout(10000),
    });
    const channelPayload = await channelResponse.json().catch(()=>({})) as {items?:Array<{id?:string}>};
    if (!channelResponse.ok || !channelPayload.items?.some(item=>item.id===channelId)) {
      return {ok:false,reason:"permission",message:"Google could not verify this channel. Reconnect YouTube with the correct account."};
    }
    const response = await fetch(url, {
      headers: {Authorization:"Bearer "+token}, cache:"no-store",signal:AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(()=>({})) as {error?:{message?:string;status?:string}};
    if (!response.ok) {
      const reason = [401,403].includes(response.status) ? "permission" : "provider";
      return {ok:false,reason,message:reason==="permission"
        ? "Google denied YouTube analytics access. Reconnect YouTube and allow the analytics permission."
        : "YouTube Analytics is temporarily unavailable. Try again later."};
    }
    return {ok:true,rows:normalizeYouTubeAnalyticsRows(payload),startDate,endDate};
  } catch {
    return {ok:false,reason:"provider",message:"Unable to retrieve YouTube Analytics right now."};
  }
}
