import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import SocialAccountsControl from "./social-accounts-control";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import { inferAnalyticsPermissionState, normalizeSocialScopes } from "@/lib/social/social-scopes";
import SocialPlatformIcon from "@/components/social-platform-icon";

export default async function SocialAccountsPage({ searchParams }: { searchParams: Promise<{ brandId?: string }> }) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const requestedBrandId = (await searchParams).brandId;
  if (requestedBrandId && !brands.some((brand) => brand.id === requestedBrandId)) notFound();
  const activeBrandId = requestedBrandId ?? brands[0]?.id ?? null;
  const activeBrand = brands.find((brand) => brand.id === activeBrandId);
  const { data: accounts } = activeBrandId
    ? await supabase
        .from("social_accounts")
        .select("id,brand_id,platform,account_name,username,status,token_expires_at,scopes,metadata")
        .eq("brand_id", activeBrandId)
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <main className="bm-accounts-page min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_78%_0%,rgba(124,58,237,.13),transparent_28rem),radial-gradient(circle_at_12%_22%,rgba(34,211,238,.06),transparent_24rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1480px]">
        <section className="relative overflow-hidden rounded-[30px] border border-white/[0.09] bg-[linear-gradient(135deg,rgba(124,58,237,.20),rgba(255,255,255,.035)_42%,rgba(34,211,238,.10))] p-6 shadow-[0_28px_90px_rgba(0,0,0,.24)] sm:p-8">
          <div className="absolute -right-24 -top-28 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
          <div className="absolute -bottom-40 left-1/3 h-80 w-80 rounded-full bg-cyan-300/10 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,.8)]" />
                Brand channels
              </div>
              <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Every channel. One place.</h1>
              <p className="bm-account-hero-description">Connect accounts and manage them by brand, without mixing destinations.</p>
              <div className="bm-account-hero-platforms" aria-label="Supported or planned integrations">
                {["facebook", "instagram", "linkedin", "threads", "bluesky", "tiktok", "x", "youtube", "pinterest", "google_business", "whatsapp_business"].map((platform) => (
                  <span key={platform} className="bm-account-hero-platform" data-platform={platform} title={platform === "youtube" ? "YouTube (planned)" : platform}>
                    <SocialPlatformIcon platform={platform} size={19} />
                  </span>
                ))}
                <span className="bm-account-hero-platform-caption">Integrations</span>
              </div>
              <Link href="/dashboard/publishing/visibility" className="mt-4 inline-flex rounded-xl border border-cyan-200/20 bg-cyan-200/[.06] px-4 py-2 text-xs font-semibold text-cyan-100">
                Publishing checks
              </Link>
              <Link href="/dashboard/publishing/certification"
                className="mt-4 inline-flex rounded-xl border border-violet-200/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white/85 hover:bg-white/15">
                Media checks
              </Link>

            </div>
            <div className="bm-active-brand-badge rounded-2xl border border-white/10 bg-white/[0.045] px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">CURRENT BRAND</p>
              <p className="mt-1 text-sm font-semibold text-white/90">{activeBrand?.name ?? "No brand selected"}</p>
              <Link href="/dashboard/brands" className="bm-active-brand-change">Change brand ↗</Link>
            </div>
          </div>
        </section>

        <SocialAccountsControl
          brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))}
          activeBrandId={activeBrandId ?? ""}
          accounts={(accounts ?? [])
            .filter((account: any) => !(account.metadata && typeof account.metadata === "object" && account.metadata.brandmindArchived === true))
            .map((account: any) => {
              const scopes = normalizeSocialScopes(account.scopes);
              const inferred = inferAnalyticsPermissionState(account.platform, scopes, {
                linkedinPostAnalyticsEnabled: process.env.LINKEDIN_ENABLE_POST_ANALYTICS === "true",
              });
              const analytics =
                account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata) &&
                account.metadata.analyticsHealth && typeof account.metadata.analyticsHealth === "object" && !Array.isArray(account.metadata.analyticsHealth)
                  ? account.metadata.analyticsHealth as Record<string, unknown>
                  : null;
              return {
                id: account.id,
                brand_id: account.brand_id,
                platform: account.platform,
                account_name: account.account_name,
                username: account.username,
                status: account.status,
                token_expires_at: account.token_expires_at,
                analytics_status:
                  inferred.status === "permission_required" || inferred.status === "unsupported"
                    ? inferred.status
                    : analytics ? String(analytics.status ?? inferred.status) : inferred.status,
                analytics_message:
                  inferred.status === "permission_required" || inferred.status === "unsupported"
                    ? inferred.message
                    : analytics && typeof analytics.message === "string"
                      ? String(analytics.message)
                      : inferred.message,
              };
            })}
        />
      </div>
    </main>
  );
}
