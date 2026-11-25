import { getInstagramDirectProviderConfig } from "@/lib/social/social-oauth";
import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import SocialAccountsControl from "./social-accounts-control";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import { inferAnalyticsPermissionState, normalizeSocialScopes } from "@/lib/social/social-scopes";

export default async function SocialAccountsPage({ searchParams }: { searchParams: Promise<{ brandId?: string; setup?:string }> }) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims?.sub) {
    return <main className="p-8">Authentication required.</main>;
  }

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const params=await searchParams;
  const requestedBrandId = params.brandId;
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
        {params.setup==="1"&&<section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 text-slate-900"><div><p className="text-xs font-semibold text-[#0F52BA]">Account type · Plan · Brand · Social accounts</p><h2 className="mt-1 text-lg font-semibold">Connect your first channels</h2><p className="text-sm text-slate-600">Connect now or add channels later.</p></div><Link href="/dashboard" className="rounded-md bg-[#0F52BA] px-4 py-2 text-sm font-semibold text-white">Finish setup</Link></section>}
        <header className="ar-simple-header"><h1>Your connected accounts</h1><div className="ar-header-actions"><Link href="/dashboard/publishing/visibility">Published posts</Link><Link href="/dashboard/publishing/certification">Media check</Link><Link href="/dashboard/brands">Brands</Link></div></header>

        <SocialAccountsControl
          instagramDirectReady={Boolean(getInstagramDirectProviderConfig().clientId && getInstagramDirectProviderConfig().clientSecret)}
          linkedInPagesReady={process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED === "true"}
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
