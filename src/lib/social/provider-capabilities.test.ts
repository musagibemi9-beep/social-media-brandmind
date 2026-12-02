import { describe, expect, it } from "vitest";
import {
  buildProviderCapabilityMap,
  capabilityBadgeText,
  DEFAULT_PROVIDER_CAPABILITIES,
} from "./provider-capabilities";

describe("provider capabilities truth catalog", () => {
  it("marks only verified live platforms as publishing=true by default", () => {
    const map = buildProviderCapabilityMap();
    const livePublishing = Object.values(map)
      .filter((c) => c.publishing)
      .map((c) => c.platform)
      .sort();
    expect(livePublishing).toEqual(["bluesky", "facebook", "instagram", "linkedin"]);
    expect(map.x.status).toBe("requires_payment");
    expect(map.x.publishing).toBe(false);
    expect(map.tiktok.status).toBe("requires_review");
    expect(map.youtube.status).toBe("pilot");
  });

  it("merges DB overrides cleanly over defaults", () => {
    const map = buildProviderCapabilityMap([
      ...DEFAULT_PROVIDER_CAPABILITIES,
      {
        platform: "threads",
        status: "live",
        publishing: true,
        analytics: true,
        note: "Approved",
      },
    ]);
    expect(map.threads.status).toBe("live");
    expect(map.threads.publishing).toBe(true);
    expect(capabilityBadgeText(map.threads)).toBe("Live publishing & insights");
    expect(capabilityBadgeText(map.x)).toBe("API tier paused");
    expect(capabilityBadgeText(map.youtube)).toBe("Private pilot");
  });
});
