export interface QueueScheduleConfig {
  timezone: string;
  slotDays: number[]; // ISO weekdays: 1 = Monday .. 7 = Sunday
  slotTimes: string[]; // "HH:MM" in 24-hour local timezone
  evergreenEnabled: boolean;
  evergreenCooldownDays: number;
  autoCrmFollowups: boolean;
}

export const DEFAULT_QUEUE_CONFIG: QueueScheduleConfig = {
  timezone: "Africa/Kampala",
  slotDays: [1, 3, 5],
  slotTimes: ["09:00", "15:00"],
  evergreenEnabled: false,
  evergreenCooldownDays: 21,
  autoCrmFollowups: true,
};

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function normalizeSlotTimes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_QUEUE_CONFIG.slotTimes];
  const valid = [...new Set(
    raw
      .filter((t): t is string => typeof t === "string")
      .map((t) => t.trim())
      .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
  )].sort();
  return valid.length ? valid.slice(0, 8) : [...DEFAULT_QUEUE_CONFIG.slotTimes];
}

export function normalizeSlotDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_QUEUE_CONFIG.slotDays];
  const valid = [...new Set(
    raw
      .map((d) => Number(d))
      .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7),
  )].sort((a, b) => a - b);
  return valid.length ? valid : [...DEFAULT_QUEUE_CONFIG.slotDays];
}

export function normalizeQueueConfig(raw?: Partial<QueueScheduleConfig> | null): QueueScheduleConfig {
  const tz = raw?.timezone && isValidTimezone(raw.timezone.trim())
    ? raw.timezone.trim().slice(0, 64)
    : DEFAULT_QUEUE_CONFIG.timezone;
  const cooldown = Number(raw?.evergreenCooldownDays);
  return {
    timezone: tz,
    slotDays: normalizeSlotDays(raw?.slotDays),
    slotTimes: normalizeSlotTimes(raw?.slotTimes),
    evergreenEnabled: Boolean(raw?.evergreenEnabled),
    evergreenCooldownDays: Number.isInteger(cooldown) && cooldown >= 7 && cooldown <= 180
      ? cooldown
      : DEFAULT_QUEUE_CONFIG.evergreenCooldownDays,
    autoCrmFollowups: raw?.autoCrmFollowups ?? DEFAULT_QUEUE_CONFIG.autoCrmFollowups,
  };
}

function zonedWallParts(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    weekday: WEEKDAY_MAP[map.weekday ?? "Mon"] ?? 1,
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour === "24" ? "0" : map.hour),
    minute: Number(map.minute),
  };
}

function wallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  // Two-pass fixed-point solver handles DST shifts cleanly without external libraries.
  let guess = targetAsUtc;
  for (let i = 0; i < 2; i++) {
    const p = zonedWallParts(guess, timeZone);
    const seenAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0);
    guess += targetAsUtc - seenAsUtc;
  }
  return guess;
}

export function computeUpcomingSlots(params: {
  config?: Partial<QueueScheduleConfig> | null;
  existingScheduledIsos?: Array<string | null | undefined>;
  afterMs?: number;
  count?: number;
  minLeadMs?: number;
  collisionWindowMs?: number;
}): string[] {
  const cfg = normalizeQueueConfig(params.config);
  const nowMs = params.afterMs ?? Date.now();
  const minLeadMs = params.minLeadMs ?? 10 * 60_000;
  const collisionWindowMs = params.collisionWindowMs ?? 20 * 60_000;
  const targetCount = Math.max(1, Math.min(20, params.count ?? 3));

  const occupied = (params.existingScheduledIsos ?? [])
    .map((iso) => (typeof iso === "string" ? Date.parse(iso) : NaN))
    .filter((ms) => Number.isFinite(ms));

  const startWall = zonedWallParts(nowMs, cfg.timezone);
  const daySet = new Set(cfg.slotDays);
  const parsedTimes = cfg.slotTimes.map((t) => {
    const [hh, mm] = t.split(":").map(Number);
    return { hh, mm };
  });

  const results: string[] = [];
  for (let dayOffset = 0; dayOffset < 90 && results.length < targetCount; dayOffset++) {
    const probeUtc = Date.UTC(startWall.year, startWall.month - 1, startWall.day + dayOffset, 12, 0, 0);
    const probeParts = zonedWallParts(probeUtc, cfg.timezone);
    if (!daySet.has(probeParts.weekday)) continue;

    for (const { hh, mm } of parsedTimes) {
      const slotMs = wallTimeToUtcMs(
        probeParts.year,
        probeParts.month,
        probeParts.day,
        hh,
        mm,
        cfg.timezone,
      );
      if (slotMs < nowMs + minLeadMs) continue;
      if (occupied.some((existing) => Math.abs(existing - slotMs) < collisionWindowMs)) continue;
      occupied.push(slotMs);
      results.push(new Date(slotMs).toISOString());
      if (results.length >= targetCount) break;
    }
  }
  return results;
}

export function computeNextOpenSlot(params: {
  config?: Partial<QueueScheduleConfig> | null;
  existingScheduledIsos?: Array<string | null | undefined>;
  afterMs?: number;
  minLeadMs?: number;
}): string {
  const [first] = computeUpcomingSlots({
    ...params,
    count: 1,
  });
  if (first) return first;
  // Deterministic fallback (+24h) if every single slot in 90 days is occupied
  return new Date((params.afterMs ?? Date.now()) + 86_400_000).toISOString();
}
