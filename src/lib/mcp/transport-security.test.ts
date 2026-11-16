import { describe, expect, it } from "vitest";
import { isAllowedMcpOrigin, mcpAuthChallengeHeader } from "./transport-security";

describe("MCP Streamable HTTP security helpers", () => {
  it("accepts server-side clients without an Origin header", () => {
    expect(isAllowedMcpOrigin(null, "https://social-media-brandmind.vercel.app")).toBe(true);
  });
  it("accepts allowed hosted clients but denies arbitrary browser origins", () => {
    const server = "https://social-media-brandmind.vercel.app";
    expect(isAllowedMcpOrigin(server, server)).toBe(true);
    expect(isAllowedMcpOrigin("https://chatgpt.com", server)).toBe(true);
    expect(isAllowedMcpOrigin("https://platform.openai.com", server)).toBe(true);
    expect(isAllowedMcpOrigin("https://unknown.example", server)).toBe(false);
    expect(isAllowedMcpOrigin("null", server)).toBe(false);
    expect(isAllowedMcpOrigin("https://chatgpt.com.attacker.example", server)).toBe(false);
  });
  it("accepts localhost only in development", () => {
    const server = "http://localhost:3000";
    expect(isAllowedMcpOrigin("http://localhost:6274", server, true)).toBe(true);
    expect(isAllowedMcpOrigin("http://localhost:6274", "https://brandmind.example", false)).toBe(false);
  });
  it("creates OAuth challenges with the correct protected resource and scopes", () => {
    expect(mcpAuthChallengeHeader("https://social-media-brandmind.vercel.app/api/mcp"))
      .toBe('Bearer resource_metadata="https://social-media-brandmind.vercel.app/.well-known/oauth-protected-resource"');
    expect(mcpAuthChallengeHeader("https://social-media-brandmind.vercel.app/api/mcp", "insufficient_scope", "brandmind:publish"))
      .toContain('error="insufficient_scope", scope="brandmind:publish"');
  });
});
