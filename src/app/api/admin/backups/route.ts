import { NextResponse } from "next/server";
import {
  extractAdminRequestContext,
  requirePlatformAdmin,
  validateAuditedAdminMutation,
} from "@/lib/admin/platform-admin";
import {
  buildWorkspaceMediaManifest,
  runIsolatedBackupRecoveryCheck,
} from "@/lib/media/backup-recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  const guard = await requirePlatformAdmin("view_workspaces");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }
  const { data, error } = await guard.admin
    .from("arstar_media_backup_manifests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) {
    return NextResponse.json({ error: "Unable to load media backup manifests." }, { status: 503, headers });
  }
  return NextResponse.json({ manifests: data ?? [] }, { headers });
}

export async function POST(request: Request) {
  const guard = await requirePlatformAdmin("manage_security_restrictions");
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, code: guard.code }, { status: guard.status, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400, headers });
  }

  const auditCheck = validateAuditedAdminMutation(body);
  if (!auditCheck.ok) {
    return NextResponse.json({ error: auditCheck.error }, { status: 400, headers });
  }

  const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
  if (!UUID_RE.test(workspaceId)) {
    return NextResponse.json({ error: "Valid workspaceId is required." }, { status: 400, headers });
  }

  const action = body.action === "verify_isolated_recovery" ? "verify_isolated_recovery" : "snapshot_manifest";

  try {
    const manifest =
      action === "verify_isolated_recovery"
        ? await runIsolatedBackupRecoveryCheck({ workspaceId, actorUserId: guard.session.userId })
        : await buildWorkspaceMediaManifest({ workspaceId, actorUserId: guard.session.userId });

    const ctx = extractAdminRequestContext(request);
    await guard.admin.from("arstar_admin_audit_logs").insert({
      actor_user_id: guard.session.userId,
      actor_role: guard.session.role,
      action: `media.backup.${action}`,
      target_type: "media_backup_manifest",
      target_id: manifest.id,
      workspace_id: workspaceId,
      reason: auditCheck.reason,
      confirmed: true,
      metadata: {
        status: manifest.status,
        verifiedByTest: manifest.verified_by_test,
        sha256: manifest.sha256_manifest_digest,
      },
      ip_hash: ctx.ipHash,
      user_agent: ctx.userAgent,
    });

    return NextResponse.json({ ok: true, manifest }, { status: 201, headers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup verification failed." },
      { status: 503, headers },
    );
  }
}
