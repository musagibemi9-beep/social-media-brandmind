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
