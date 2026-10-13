import { describe, expect, it } from "vitest";

function increment(target: Record<string, number>, key: unknown) {
  if (typeof key !== "string" || !key.trim()) return;
  const normalized = key.trim().slice(0, 80);
  target[normalized] = (target[normalized] ?? 0) + 1;
}

function mergeCounts(existing: Record<string, unknown> | null, incoming: Record<string, number>) {
  const merged: Record<string, number> = {};
  for (const [key, value] of Object.entries(existing ?? {})) {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) merged[key] = value;
  }
  for (const [key, value] of Object.entries(incoming)) merged[key] = (merged[key] ?? 0) + value;
  return merged;
}

describe("BrandMind learning aggregation", () => {
  it("aggregates repeated signals without losing previous counts", () => {
    const incoming: Record<string, number> = {};
    increment(incoming, "feedback");
    increment(incoming, "feedback");
    increment(incoming, "approved");
    expect(mergeCounts({ feedback: 3, rejected: 1, malformed: "nope" }, incoming)).toEqual({
      feedback: 5,
      rejected: 1,
      approved: 1,
    });
  });

  it("ignores empty or non-string categories and bounds keys", () => {
    const incoming: Record<string, number> = {};
    increment(incoming, "");
    increment(incoming, null);
    increment(incoming, "x".repeat(100));
    expect(Object.keys(incoming)).toHaveLength(1);
    expect(Object.keys(incoming)[0]).toHaveLength(80);
  });
});
