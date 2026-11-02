import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkSocialAccountProviderHealth } from "@/lib/social/social-account-health";
import { recordOperationalEvent, resolveOperationalEvent } from "@/lib/operations/monitoring";
import { markWorkerFailed, markWorkerStarted, markWorkerSucceeded } from "@/lib/operations/worker-heartbeats";

export const runtime = "nodejs";
export const maxDuration = 60;

async function isAuthorizedScheduler(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authorization === `Bearer ${cronSecret}`) return true;

  const candidateToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (!candidateToken) return false;

  try {
    const client = createAdminClient();
    const { data, error } = await client.rpc("verify_brandmind_account_health_cron_token", {
      candidate_token: candidateToken,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

async function processAccountHealth(request: Request) {
  if (!(await isAuthorizedScheduler(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const startedAtMs = Date.now();
  await markWorkerStarted("account-health-processor");

  try {
    const admin = createAdminClient();
    const { data: accounts, error } = await admin
      .from("social_accounts")
      .select("id,brand_id,platform,provider_account_id,account_name,username,status,scopes,access_token_encrypted,refresh_token_encrypted,token_expires_at,refresh_token_expires_at,metadata")
      .eq("status", "connected")
      .order("updated_at", { ascending: true })
      .limit(30);
    if (error) throw error;

    let checked = 0;
    let healthy = 0;
    let unhealthy = 0;

    for (const account of accounts ?? []) {
      const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
        ? account.metadata as Record<string, unknown>
        : null;
      if (metadata?.brandmindArchived === true) continue;

      checked += 1;
      const result = await checkSocialAccountProviderHealth(account);

      if (result.provider.ok) {
        healthy += 1;
        await resolveOperationalEvent("account-health:" + account.id);
        continue;
      }

      unhealthy += 1;
      const message = typeof result.provider.error === "string"
        ? result.provider.error
        : "Provider authorization health check failed.";

      await recordOperationalEvent({
        dedupeKey: "account-health:" + account.id,
        category: "oauth",
        severity: result.provider.needsReconnect ? "error" : "warning",
        source: "api/social/accounts/health/process",
        summary: result.provider.needsReconnect
          ? account.platform + " account authorization requires reconnection."
          : account.platform + " account health check failed.",
        brandId: account.brand_id,
        socialAccountId: account.id,
        details: {
          platform: account.platform,
          accountName: account.account_name,
          username: account.username,
          providerMessage: message.slice(0, 500),
          recommendedAction: result.provider.needsReconnect
            ? "Reconnect this social account before scheduling or publishing."
            : "Check the provider status and retry the account health check.",
        },
      });
    }

    await markWorkerSucceeded("account-health-processor", startedAtMs, {
      checked,
      healthy,
      unhealthy,
    });
    await resolveOperationalEvent("worker:account-health-processor");

    return NextResponse.json({
      ok: true,
      checked,
      healthy,
      unhealthy,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Account health worker failed.";
    await markWorkerFailed("account-health-processor", startedAtMs, message);
    await recordOperationalEvent({
      dedupeKey: "worker:account-health-processor",
      category: "system",
      severity: "critical",
      source: "api/social/accounts/health/process",
      summary: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return processAccountHealth(request);
}

export async function POST(request: Request) {
  return processAccountHealth(request);
}
