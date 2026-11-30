import { describe, expect, it, vi } from "vitest";
import { ALWAYS_FREE_CAPABILITIES, evaluateStorageThresholds } from "./entitlements";

vi.mock("server-only", () => ({}));

describe("Stage 1 entitlement & storage threshold rules", () => {
  it("preserves all free analytics and free CRM basics across every tier", () => {
    for (const key of [
      "analytics",
      "free_insights",
      "csv_export",
      "best_time",
      "basic_crm",
      "crmBasic",
      "manual_core",
    ]) {
      expect(ALWAYS_FREE_CAPABILITIES.has(key)).toBe(true);
    }
  });

  it("raises clean 80%, 95%, and 100% storage threshold alerts with non-destructive messaging", () => {
    const mb = 1024 * 1024;
    expect(evaluateStorageThresholds(50 * mb, 100)).toMatchObject({ level: "healthy", usedPct: 50 });
    expect(evaluateStorageThresholds(82 * mb, 100)).toMatchObject({ level: "warning_80", usedPct: 82 });
    expect(evaluateStorageThresholds(96 * mb, 100)).toMatchObject({ level: "critical_95", usedPct: 96 });
    const full = evaluateStorageThresholds(100 * mb, 100);
    expect(full.level).toBe("blocked_100");
    expect(full.nonDestructiveNotice).toMatch(/Existing media stays intact/i);
    expect(evaluateStorageThresholds(null, 100).level).toBe("unavailable");
    expect(evaluateStorageThresholds(50 * mb, null).level).toBe("unlimited");
  });
});
