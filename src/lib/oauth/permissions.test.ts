import { describe, expect, it } from "vitest";
import { requiredToolScope, requestedScopesAreAllowed, toolIsAuthorized } from "./permissions";

describe("BrandMind OAuth least privilege", () => {
  it("classifies public actions by side effect", () => {
    expect(requiredToolScope("brandmind_profile")).toBe("brandmind:read");
    expect(requiredToolScope("brandmind_get_calendar")).toBe("brandmind:read");
    expect(requiredToolScope("brandmind_create_campaign_plan")).toBe("brandmind:plan");
    expect(requiredToolScope("brandmind_create_draft")).toBe("brandmind:drafts");
    expect(requiredToolScope("brandmind_schedule_post")).toBe("brandmind:schedule");
    expect(requiredToolScope("brandmind_publish_now")).toBe("brandmind:publish");
    expect(requiredToolScope("brandmind_disconnect_account")).toBe("brandmind:manage");
    expect(requiredToolScope("future_unsafe_tool")).toBe("brandmind:manage");
  });
  it("never allows scheduling or publishing with draft, plan or read-only tokens", () => {
    for (const scope of ["brandmind:read","brandmind:drafts","brandmind:plan","brandmind:schedule"]) {
      expect(toolIsAuthorized(new Set([scope]), "brandmind_publish_now")).toBe(false);
    }
    expect(toolIsAuthorized(new Set(["brandmind:drafts"]), "brandmind_create_draft")).toBe(true);
    expect(toolIsAuthorized(new Set(["brandmind:publish"]), "brandmind_publish_now")).toBe(true);
    expect(toolIsAuthorized(new Set(["brandmind:publish"]), "brandmind_get_content")).toBe(false);
  });
  it("preserves legacy write scope only for old write operations", () => {
    expect(toolIsAuthorized(new Set(["brandmind:write"]), "brandmind_publish_now")).toBe(true);
    expect(toolIsAuthorized(new Set(["brandmind:write"]), "brandmind_profile")).toBe(false);
  });
  it("denies unclassified tools for every scope including legacy write", () => {
    for(const scope of ["brandmind:read","brandmind:plan","brandmind:drafts","brandmind:schedule","brandmind:publish","brandmind:manage","brandmind:write"]){
      expect(toolIsAuthorized(new Set([scope]),"brandmind_unknown_action")).toBe(false);
    }
  });
  it("rejects unknown or empty scopes", () => {
    expect(requestedScopesAreAllowed("brandmind:read brandmind:drafts")).toBe(true);
    expect(requestedScopesAreAllowed("brandmind:read admin")).toBe(false);
    expect(requestedScopesAreAllowed("")).toBe(false);
  });
});
