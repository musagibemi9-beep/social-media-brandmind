import { describe, expect, it } from "vitest";
import { computeNextOpenSlot, computeUpcomingSlots, normalizeQueueConfig } from "./queue-slots";

describe("queue-slots automation engine", () => {
  it("normalizes invalid timezones, weekdays, times, and bounds cooldown days", () => {
    const cfg = normalizeQueueConfig({
      timezone: "Invalid/Mars",
      slotDays: [0, 3, 9, 3, 5],
      slotTimes: ["99:00", "14:30", "08:00", "14:30"],
      evergreenCooldownDays: 2,
    });
    expect(cfg.timezone).toBe("Africa/Kampala");
    expect(cfg.slotDays).toEqual([3, 5]);
    expect(cfg.slotTimes).toEqual(["08:00", "14:30"]);
    expect(cfg.evergreenCooldownDays).toBe(21);
  });

  it("picks the earliest matching slot in Africa/Kampala respecting minLeadMs", () => {
    // 2026-12-07 is a Monday (UTC 05:30 = EAT 08:30, which is 30 min before Mon 09:00 EAT = 06:00Z)
    const afterMs = Date.parse("2026-12-07T05:30:00.000Z");
    const slot = computeNextOpenSlot({
      config: { timezone: "Africa/Kampala", slotDays: [1, 3, 5], slotTimes: ["09:00", "15:00"] },
      afterMs,
    });
    expect(slot).toBe("2026-12-07T06:00:00.000Z");
  });

  it("skips occupied slots within the collision window and returns sequential slots", () => {
    const afterMs = Date.parse("2026-12-07T05:30:00.000Z");
    const upcoming = computeUpcomingSlots({
      config: { timezone: "Africa/Kampala", slotDays: [1, 3, 5], slotTimes: ["09:00", "15:00"] },
      existingScheduledIsos: ["2026-12-07T06:05:00.000Z"], // collides with Mon 09:00 EAT (06:00Z)
      afterMs,
      count: 3,
    });
    expect(upcoming).toEqual([
      "2026-12-07T12:00:00.000Z", // Mon 15:00 EAT
      "2026-12-09T06:00:00.000Z", // Wed 09:00 EAT
      "2026-12-09T12:00:00.000Z", // Wed 15:00 EAT
    ]);
  });

  it("handles US DST spring-forward transitions cleanly and supports 36 candidate slots", () => {
    // 2026-03-08 is US DST spring-forward in America/New_York (EDT starts 02:00)
    const afterMs = Date.parse("2026-03-08T12:00:00.000Z");
    const slots = computeUpcomingSlots({
      config: { timezone: "America/New_York", slotDays: [1, 3, 5], slotTimes: ["09:00"] },
      afterMs,
      count: 36,
    });
    expect(slots.length).toBe(36);
    // Monday 2026-03-09 09:00 EDT = 13:00Z (UTC-4)
    expect(slots[0]).toBe("2026-03-09T13:00:00.000Z");
  });
});
