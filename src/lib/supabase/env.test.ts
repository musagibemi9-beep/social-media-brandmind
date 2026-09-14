import { describe, expect, it } from "vitest";
import { getSupabasePublicEnv } from "./env";

describe("Supabase public environment", () => {
  it("reads the configured public Supabase variables", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";

    expect(getSupabasePublicEnv()).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "test-publishable-key",
    });
  });
});
