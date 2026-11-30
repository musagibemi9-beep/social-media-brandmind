import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  canPerformAdminAction,
  evaluateAdminAccessPolicy,
  hashAdminIp,
  isPlatformAdminRole,
  parseBootstrapAdminIds,
  validateAuditedAdminMutation,
  type AdminCapability,
  type PlatformAdminRole,
} from "./platform-admin-policy";

export {
  canPerformAdminAction,
  evaluateAdminAccessPolicy,
  isPlatformAdminRole,
  validateAuditedAdminMutation,
  type AdminCapability,
  type PlatformAdminRole,
};

export interface VerifiedAdminSession {
  userId: string;
  email: string | null;
  role: PlatformAdminRole;
  source: "database" | "bootstrap_env";
  aal: string | null;
  bootstrapWarning: string | null;
}

export type RequireAdminResult =
  | { ok: true; session: VerifiedAdminSession; admin: ReturnType<typeof createAdminClient> }
  | { ok: false; status: 401 | 403 | 503; code: string; error: string };

export async function requirePlatformAdmin(capability: AdminCapability): Promise<RequireAdminResult> {
  try {
    const supabase = await createClient();
    const { data: userRes, error: authError } = await supabase.auth.getUser();
    const user = userRes?.user ?? null;
    if (authError || !user) {
      return { ok: false, status: 401, code: "AUTH_REQUIRED", error: "Sign in required for admin access." };
    }

    const [{ data: aal }, { data: factorsData }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    const currentLevel = aal?.currentLevel ?? null;
    const listedTotp = factorsData?.totp ?? [];
    const fallbackFactors = Array.isArray(user.factors) ? user.factors : [];
    const hasVerifiedFactor =
      listedTotp.some((f) => f.status === "verified") ||
      fallbackFactors.some((f) => f.status === "verified");

    const admin = createAdminClient();
    const [rowRes, countRes] = await Promise.all([
      admin
        .from("arstar_platform_admins")
        .select("user_id, role, status, require_mfa, revoked_at")
        .eq("user_id", user.id)
        .maybeSingle(),
      admin
        .from("arstar_platform_admins")
        .select("user_id", { count: "exact", head: true })
        .eq("status", "active")
        .is("revoked_at", null),
    ]);

    if (rowRes.error || countRes.error) {
      return {
        ok: false,
        status: 503,
        code: "ADMIN_REGISTRY_UNAVAILABLE",
        error: "Platform administrator registry verification is temporarily unavailable.",
      };
    }

    const decision = evaluateAdminAccessPolicy({
      userId: user.id,
      emailConfirmed: Boolean(user.email_confirmed_at),
      dbAdminRow: rowRes.data,
      activeDbAdminCount: countRes.count ?? 0,
      bootstrapEnvIds: process.env.ARSTAR_BOOTSTRAP_SUPER_ADMIN_IDS,
      bootstrapDisabledEnv: process.env.ARSTAR_BOOTSTRAP_DISABLE,
      hasVerifiedFactor,
      currentAal: currentLevel,
      capability,
    });

    if (!decision.ok) {
      return decision;
    }

    return {
      ok: true,
      session: {
        userId: user.id,
        email: user.email ?? null,
        role: decision.role,
        source: decision.source,
        aal: currentLevel,
        bootstrapWarning: decision.bootstrapWarning,
      },
      admin,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "ADMIN_AUTH_UNAVAILABLE",
      error: "Platform administrator authentication is temporarily unavailable.",
    };
  }
}

export function extractAdminRequestContext(request?: Request): {
  ipHash: string | null;
  userAgent: string | null;
} {
  const ipHeader =
    request?.headers.get("x-forwarded-for") || request?.headers.get("x-real-ip") || null;
  const userAgent = request?.headers.get("user-agent")?.slice(0, 200) ?? null;
  return {
    ipHash: hashAdminIp(ipHeader),
    userAgent,
  };
}

export async function recordAdminAuditLog(input: {
  admin: ReturnType<typeof createAdminClient>;
  session: VerifiedAdminSession;
  action: string;
  targetType: string;
  targetId?: string | null;
  workspaceId?: string | null;
  reason: string;
  metadata?: Record<string, unknown>;
  request?: Request;
}): Promise<void> {
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 3) {
    throw new Error("Audit log reason must be at least 3 characters.");
  }

  const { ipHash, userAgent } = extractAdminRequestContext(input.request);

  const { error } = await input.admin.from("arstar_admin_audit_logs").insert({
    actor_user_id: input.session.userId,
    actor_role: input.session.role,
    action: input.action.slice(0, 120),
    target_type: input.targetType.slice(0, 80),
    target_id: input.targetId ? input.targetId.slice(0, 120) : null,
    workspace_id: input.workspaceId ?? null,
    reason: cleanReason.slice(0, 500),
    confirmed: true,
    metadata: {
      ...(input.metadata ?? {}),
      actorEmail: input.session.email,
      authSource: input.session.source,
    },
    ip_hash: ipHash,
    user_agent: userAgent,
  });

  if (error) {
    throw new Error("Failed to write immutable admin audit log: " + error.message);
  }
}

export { parseBootstrapAdminIds };
