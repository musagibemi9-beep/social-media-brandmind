import { describe, expect, it } from "vitest";
import {
  canPerformAdminAction,
  evaluateAdminAccessPolicy,
  hashAdminIp,
  isPlatformAdminRole,
  parseBootstrapAdminIds,
  validateAuditedAdminMutation,
} from "./platform-admin-policy";

describe("platform admin RBAC, strict MFA & audit guard", () => {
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

  it("blocks DB admins without enrolled TOTP factors or without AAL2 step-up", () => {
    const noFactor = evaluateAdminAccessPolicy({
      userId: "11111111-1111-4111-8111-111111111111",
      emailConfirmed: true,
      dbAdminRow: { role: "super_admin", status: "active", require_mfa: true },
      activeDbAdminCount: 1,
      bootstrapEnvIds: undefined,
      hasVerifiedFactor: false,
      currentAal: "aal1",
      capability: "view_overview",
    });
    expect(noFactor).toMatchObject({ ok: false, status: 403, code: "MFA_ENROLLMENT_REQUIRED" });

    const aal1 = evaluateAdminAccessPolicy({
      userId: "11111111-1111-4111-8111-111111111111",
      emailConfirmed: true,
      dbAdminRow: { role: "super_admin", status: "active", require_mfa: true },
      activeDbAdminCount: 1,
      bootstrapEnvIds: undefined,
      hasVerifiedFactor: true,
      currentAal: "aal1",
      capability: "view_overview",
    });
    expect(aal1).toMatchObject({ ok: false, status: 403, code: "MFA_STEP_UP_REQUIRED" });

    const verified = evaluateAdminAccessPolicy({
      userId: "11111111-1111-4111-8111-111111111111",
      emailConfirmed: true,
      dbAdminRow: { role: "super_admin", status: "active", require_mfa: true },
      activeDbAdminCount: 1,
      bootstrapEnvIds: undefined,
      hasVerifiedFactor: true,
      currentAal: "aal2",
      capability: "view_overview",
    });
    expect(verified).toMatchObject({ ok: true, role: "super_admin", source: "database" });
  });

  it("enforces MFA on bootstrap env admins and retires bootstrap once active DB admins exist", () => {
    const bootId = "11111111-1111-4111-8111-111111111111";

    // Bootstrap without enrolled MFA is rejected (no MFA bypass)
    const bootNoMfa = evaluateAdminAccessPolicy({
      userId: bootId,
      emailConfirmed: true,
      dbAdminRow: null,
      activeDbAdminCount: 0,
      bootstrapEnvIds: bootId,
      hasVerifiedFactor: false,
      currentAal: "aal1",
      capability: "view_overview",
    });
    expect(bootNoMfa).toMatchObject({ ok: false, status: 403, code: "MFA_ENROLLMENT_REQUIRED" });

    // Bootstrap with enrolled MFA + AAL2 works ONLY while zero DB admins exist
    const bootAllowed = evaluateAdminAccessPolicy({
      userId: bootId,
      emailConfirmed: true,
      dbAdminRow: null,
      activeDbAdminCount: 0,
      bootstrapEnvIds: bootId,
      hasVerifiedFactor: true,
      currentAal: "aal2",
      capability: "manage_admins",
    });
    expect(bootAllowed).toMatchObject({ ok: true, role: "super_admin", source: "bootstrap_env" });

    // Once active DB admins exist, bootstrap env is automatically retired
    const bootRetired = evaluateAdminAccessPolicy({
      userId: bootId,
      emailConfirmed: true,
      dbAdminRow: null,
      activeDbAdminCount: 1,
      bootstrapEnvIds: bootId,
      hasVerifiedFactor: true,
      currentAal: "aal2",
      capability: "view_overview",
    });
    expect(bootRetired).toMatchObject({ ok: false, status: 403, code: "BOOTSTRAP_RETIRED" });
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
