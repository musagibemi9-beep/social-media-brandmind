import { createHash } from "node:crypto";

export const PLATFORM_ADMIN_ROLES = [
  "super_admin",
  "support_agent",
  "billing_admin",
  "security_auditor",
  "read_only_admin",
] as const;

export type PlatformAdminRole = (typeof PLATFORM_ADMIN_ROLES)[number];

export type AdminCapability =
  | "view_overview"
  | "view_support"
  | "manage_support"
  | "view_billing"
  | "manage_billing"
  | "view_workspaces"
  | "manage_support_holds"
  | "manage_security_restrictions"
  | "view_audit_logs"
  | "view_admins"
  | "manage_admins";

const ROLE_CAPABILITIES: Record<PlatformAdminRole, ReadonlySet<AdminCapability>> = {
  super_admin: new Set<AdminCapability>([
    "view_overview",
    "view_support",
    "manage_support",
    "view_billing",
    "manage_billing",
    "view_workspaces",
    "manage_support_holds",
    "manage_security_restrictions",
    "view_audit_logs",
    "view_admins",
    "manage_admins",
  ]),
  support_agent: new Set<AdminCapability>([
    "view_overview",
    "view_support",
    "manage_support",
    "view_billing",
    "view_workspaces",
    "manage_support_holds",
  ]),
  billing_admin: new Set<AdminCapability>([
    "view_overview",
    "view_billing",
    "manage_billing",
    "view_workspaces",
    "view_audit_logs",
  ]),
  security_auditor: new Set<AdminCapability>([
    "view_overview",
    "view_workspaces",
    "manage_security_restrictions",
    "view_audit_logs",
    "view_admins",
  ]),
  read_only_admin: new Set<AdminCapability>([
    "view_overview",
    "view_support",
    "view_billing",
    "view_workspaces",
    "view_audit_logs",
    "view_admins",
  ]),
};

export function isPlatformAdminRole(value: unknown): value is PlatformAdminRole {
  return typeof value === "string" && (PLATFORM_ADMIN_ROLES as readonly string[]).includes(value);
}

export function canPerformAdminAction(role: PlatformAdminRole, capability: AdminCapability): boolean {
  return ROLE_CAPABILITIES[role].has(capability);
}

export function parseBootstrapAdminIds(envValue: string | undefined): Set<string> {
  if (!envValue) return new Set();
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return new Set(
    envValue
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => uuidRe.test(s)),
  );
}

export interface AdminAccessPolicyInput {
  userId: string;
  emailConfirmed: boolean;
  dbAdminRow: {
    role: string;
    status: string;
    require_mfa?: boolean | null;
    revoked_at?: string | null;
  } | null;
  activeDbAdminCount: number;
  bootstrapEnvIds: string | undefined;
  bootstrapDisabledEnv?: string | undefined;
  hasVerifiedFactor: boolean;
  currentAal: string | null;
  capability: AdminCapability;
}

export type AdminAccessPolicyDecision =
  | {
      ok: true;
      role: PlatformAdminRole;
      source: "database" | "bootstrap_env";
      bootstrapWarning: string | null;
    }
  | {
      ok: false;
      status: 403;
      code:
        | "ADMIN_ACCESS_REVOKED"
        | "ADMIN_ROLE_INVALID"
        | "BOOTSTRAP_RETIRED"
        | "PLATFORM_ADMIN_REQUIRED"
        | "MFA_ENROLLMENT_REQUIRED"
        | "MFA_STEP_UP_REQUIRED"
        | "ADMIN_CAPABILITY_DENIED";
      error: string;
    };

/**
 * Pure policy evaluation for platform administration:
 * - Enforces strict MFA enrollment (verified TOTP factor required before access) AND AAL2 session verification.
 * - Never grants an MFA bypass to bootstrap env admins.
 * - Automatically retires env bootstrap once at least one active DB admin exists (or when ARSTAR_BOOTSTRAP_DISABLE=true).
 */
export function evaluateAdminAccessPolicy(input: AdminAccessPolicyInput): AdminAccessPolicyDecision {
  let resolvedRole: PlatformAdminRole | null = null;
  let source: "database" | "bootstrap_env" = "database";
  let bootstrapWarning: string | null = null;

  if (input.dbAdminRow) {
    if (input.dbAdminRow.status !== "active" || input.dbAdminRow.revoked_at) {
      return {
        ok: false,
        status: 403,
        code: "ADMIN_ACCESS_REVOKED",
        error: "Platform administrator access is suspended or revoked.",
      };
    }
    if (!isPlatformAdminRole(input.dbAdminRow.role)) {
      return {
        ok: false,
        status: 403,
        code: "ADMIN_ROLE_INVALID",
        error: "Invalid platform administrator role.",
      };
    }
    resolvedRole = input.dbAdminRow.role;
  } else {
    const bootstrapIds = parseBootstrapAdminIds(input.bootstrapEnvIds);
    const matchesBootstrap = bootstrapIds.has(input.userId.toLowerCase()) && input.emailConfirmed;
    if (matchesBootstrap) {
      if (input.bootstrapDisabledEnv === "true" || input.activeDbAdminCount > 0) {
        return {
          ok: false,
          status: 403,
          code: "BOOTSTRAP_RETIRED",
          error:
            "Bootstrap environment access is retired once active database admins exist. Register your user in arstar_platform_admins.",
        };
      }
      resolvedRole = "super_admin";
      source = "bootstrap_env";
      bootstrapWarning =
        "Bootstrap mode active (zero DB admins recorded). Register your super_admin record in arstar_platform_admins and clear ARSTAR_BOOTSTRAP_SUPER_ADMIN_IDS.";
    }
  }

  if (!resolvedRole) {
    return {
      ok: false,
      status: 403,
      code: "PLATFORM_ADMIN_REQUIRED",
      error: "Platform administrator privileges are required for this resource.",
    };
  }

  // Strict MFA: EVERY platform admin (DB-stored OR bootstrap) must enroll a verified TOTP factor
  // and hold an active AAL2 session before accessing any admin surface or endpoint.
  if (!input.hasVerifiedFactor) {
    return {
      ok: false,
      status: 403,
      code: "MFA_ENROLLMENT_REQUIRED",
      error:
        "Two-factor authenticator enrollment is mandatory before accessing platform administration. Enroll a TOTP authenticator in Settings > Account security.",
    };
  }

  if (input.currentAal !== "aal2") {
    return {
      ok: false,
      status: 403,
      code: "MFA_STEP_UP_REQUIRED",
      error: "Complete two-factor verification (AAL2) before performing platform administration.",
    };
  }

  if (!canPerformAdminAction(resolvedRole, input.capability)) {
    return {
      ok: false,
      status: 403,
      code: "ADMIN_CAPABILITY_DENIED",
      error: `Your admin role (${resolvedRole}) does not permit ${input.capability}.`,
    };
  }

  return {
    ok: true,
    role: resolvedRole,
    source,
    bootstrapWarning,
  };
}

export function validateAuditedAdminMutation(input: {
  reason?: unknown;
  confirmed?: unknown;
}): { ok: true; reason: string } | { ok: false; error: string } {
  if (input.confirmed !== true) {
    return { ok: false, error: "Explicit confirmation (confirmed: true) is required for administrative changes." };
  }
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) {
    return { ok: false, error: "A clear audit reason (3–500 characters) is required for administrative actions." };
  }
  return { ok: true, reason };
}

export function hashAdminIp(rawIp: string | null | undefined): string | null {
  if (!rawIp || !rawIp.trim()) return null;
  const firstIp = rawIp.split(",")[0]?.trim();
  if (!firstIp) return null;
  return createHash("sha256").update(firstIp).digest("hex").slice(0, 32);
}
