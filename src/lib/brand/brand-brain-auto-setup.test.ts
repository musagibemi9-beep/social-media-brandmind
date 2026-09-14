import { describe, expect, it } from "vitest";
import { normalizeBrandBrainAutoSetup } from "@/lib/brand/brand-brain-auto-setup";

describe("normalizeBrandBrainAutoSetup", () => {
  it("keeps supported profile, identity and knowledge fields", () => {
    const result = normalizeBrandBrainAutoSetup({
      profile: { mission: "Serve communities", values: ["Trust"] },
      identity: { primaryColor: "#005499", headingFont: "Montserrat" },
      knowledge: [{ title: "About", knowledgeType: "fact", content: "Community-led development." }],
    });
    expect(result.profile.mission).toBe("Serve communities");
    expect(result.identity.primaryColor).toBe("#005499");
    expect(result.knowledge).toHaveLength(1);
  });
});
