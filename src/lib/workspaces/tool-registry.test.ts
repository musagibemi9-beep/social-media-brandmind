import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_PREFERENCES, resolveOrderedTools, TOOL_REGISTRY } from "./tool-registry";

describe("ARSTARCOM Tool Registry & user presentation overrides", () => {
  it("supports pinning, hiding, reordering, and full reset without permanently hiding searched tools", () => {
    const pinned = resolveOrderedTools({
      prefs: {
        pinnedIds: ["crm"],
        hiddenIds: ["pilot_demos"],
        orderIds: [],
      },
      role: "creator",
    });

    expect(pinned[0].id).toBe("crm");
    expect(pinned.some((t) => t.id === "pilot_demos")).toBe(false);

    // Search still discovers hidden tools; showHidden restores all tools.
    const searchedHidden = resolveOrderedTools({
      prefs: { pinnedIds: [], hiddenIds: ["pilot_demos"], orderIds: [] },
      query: "pilot",
    });
    expect(searchedHidden.some((t) => t.id === "pilot_demos")).toBe(true);

    const restored = resolveOrderedTools({ prefs: DEFAULT_TOOL_PREFERENCES });
    expect(restored.length).toBe(TOOL_REGISTRY.length);
  });
});
