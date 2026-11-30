import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  canPerformAdminAction,
  hashAdminIp,
  isPlatformAdminRole,
  parseBootstrapAdminIds,
  validateAuditedAdminMutation,
  type AdminCapability,
  type PlatformAdminRole,
} from "./platform-admin-policy";

export {
  canPerformAdminAction,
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

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const currentLevel = aal?.currentLevel ?? null;
    const nextLevel = aal?.nextLevel ?? null;
    if (nextLevel === "aal2" && currentLevel !== "aal2") {
      return {
        ok: false,
        status: 403,
        code: "MFA_STEP_UP_REQUIRED",
        error: "Complete two-factor verification before performing platform administration.",
      };
    }

    const admin = createAdminClient();
    const { data: row, error: adminErr } = await admin
      .from("arstar_platform_admins")
      .select("user_id, role, status, require_mfa, revoked_at")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminErr) {
      return {
        ok: false,
        status: 503,
        code: "ADMIN_REGISTRY_UNAVAILABLE",
        error: "Platform administrator registry verification is temporarily unavailable.",
      };
    }

    let resolvedRole: PlatformAdminRole | null = null;
    let source: "database" | "bootstrap_env" = "database";
    let requireMfa = true;

    if (row) {
      if (row.status !== "active" || row.revoked_at) {
        return {
          ok: false,
          status: 403,
          code: "ADMIN_ACCESS_REVOKED",
          error: "Platform administrator access is suspended or revoked.",
        };
      }
      if (!isPlatformAdminRole(row.role)) {
        return {
          ok: false,
          status: 403,
          code: "ADMIN_ROLE_INVALID",
          error: "Invalid platform administrator role.",
        };
      }
      resolvedRole = row.role;
      requireMfa = row.require_mfa !== false;
    } else {
      const bootstrapIds = parseBootstrapAdminIds(process.env.ARSTAR_BOOTSTRAP_SUPER_ADMIN_IDS);
      if (bootstrapIds.has(user.id.toLowerCase()) && Boolean(user.email_confirmed_at)) {
        resolvedRole = "super_admin";
        source = "bootstrap_env";
        requireMfa = false;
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

    // If MFA is required by policy and the user has enrolled TOTP factors, ensure AAL2.
    const hasVerifiedFactor = Array.isArray(user.factors)
      ? user.factors.some((f) => f.status === "verified")
      : false;
    if (requireMfa && hasVerifiedFactor && currentLevel !== "aal2") {
      return {
        ok: false,
        status: 403,
        code: "MFA_STEP_UP_REQUIRED",
        error: "Two-factor authentication step-up is required for platform administrators.",
      };
    }

    if (!canPerformAdminAction(resolvedRole, capability)) {
      return {
        ok: false,
        status: 403,
        code: "ADMIN_CAPABILITY_DENIED",
        error: `Your admin role (${resolvedRole}) does not permit ${capability}.`,
      };
    }

    return {
      ok: true,
      session: {
        userId: user.id,
        email: user.email ?? null,
        role: resolvedRole,
        source,
        aal: currentLevel,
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

  const ipHeader = input.request?.headers.get("x-forwarded-for") || input.request?.headers.get("x-real-ip") || null;
  const ua = input.request?.headers.get("user-agent")?.slice(0, 200) ?? null;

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
    ip_hash: hashAdminIp(ipHeader),
    user_agent: ua,
  });

  if (error) {
    throw new Error("Failed to write immutable admin audit log: " + error.message);
  }
}
