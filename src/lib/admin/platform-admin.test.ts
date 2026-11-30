import { describe, expect, it } from "vitest";
import {
  canPerformAdminAction,
  hashAdminIp,
  isPlatformAdminRole,
  parseBootstrapAdminIds,
  validateAuditedAdminMutation,
} from "./platform-admin-policy";

describe("platform admin RBAC and audit guard", () => {
  it("validates platform admin roles and strictly enforces capability matrix", () => {
    expect(isPlatformAdminRole("super_admin")).toBe(true);
    expect(isPlatformAdminRole("owner")).toBe(false);
    expect(canPerformAdminAction("super_admin", "manage_admins")).toBe(true);
    expect(canPerformAdminAction("support_agent", "manage_support")).toBe(true);
    expect(canPerformAdminAction("support_agent", "manage_billing")).toBe(false);
    expect(canPerformAdminAction("support_agent", "manage_security_restrictions")).toBe(false);
    expect(canPerformAdminAction("billing_admin", "manage_billing")).toBe(true);
    expect(canPerformAdminAction("billing_admin", "manage_support")).toBe(false);
    expect(canPerformAdminAction("security_auditor", "manage_security_restrictions")).toBe(true);
    expect(canPerformAdminAction("security_auditor", "manage_admins")).toBe(false);
    expect(canPerformAdminAction("read_only_admin", "view_audit_logs")).toBe(true);
    expect(canPerformAdminAction("read_only_admin", "manage_billing")).toBe(false);
  });

  it("requires explicit confirmation and meaningful reason for every audited admin write", () => {
    expect(validateAuditedAdminMutation({ confirmed: false, reason: "Approved upgrade" }).ok).toBe(false);
    expect(validateAuditedAdminMutation({ confirmed: true, reason: "ok" }).ok).toBe(false);
    expect(validateAuditedAdminMutation({ confirmed: true, reason: "Approved after verifying workspace receipt" })).toEqual({
      ok: true,
      reason: "Approved after verifying workspace receipt",
    });
  });

  it("parses bootstrap UUID allowlists cleanly and hashes IP addresses one-way", () => {
    const ids = parseBootstrapAdminIds("11111111-1111-4111-8111-111111111111, not-a-uuid, 22222222-2222-4222-8222-222222222222");
    expect(ids.size).toBe(2);
    expect(ids.has("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(ids.has("not-a-uuid")).toBe(false);

    const hashed = hashAdminIp("203.0.113.10, 10.0.0.1");
    expect(hashed).toMatch(/^[a-f0-9]{32}$/);
    expect(hashed).toBe(hashAdminIp("203.0.113.10"));
    expect(hashAdminIp("")).toBeNull();
  });
});
