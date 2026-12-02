import { brandDisplayStatus } from "@/lib/brand/brand-display-status";
import Link from "next/link";
import { createBrandAction } from "./actions";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { getWorkspaceUsageSummary } from "@/lib/billing/workspace-usage";
import { createClient } from "@/lib/supabase/server";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";

export default async function BrandsPage({searchParams}:{searchParams:Promise<{setup?:string;error?:string;created?:string}>}) {
  const params = await searchParams;
  const setup = params.setup === "1";
  const creationError = params.error === "invalid"
    ? "Enter a brand name and a valid website URL."
    : params.error === "limit"
      ? "Workspace brand limit reached. Existing brands remain safe; add brand capacity or archive an unused brand."
      : params.error
        ? "Your brand could not be created. Please try again."
        : null;
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const usageSummary = activeWorkspace ? await getWorkspaceUsageSummary(activeWorkspace.id) : null;
  const brandIds = [...new Set(workspaces.flatMap((workspace) => workspace.brands.map((brand) => brand.id)))];
  const supabase = await createClient();
  const {data:profile}=await supabase.auth.getUser();
  const personal=profile.user?.user_metadata?.arstar_onboarding_segment==="personal";
  const { data: brandConnections } = brandIds.length
    ? await supabase.from("social_accounts").select("brand_id,platform,status,metadata").in("brand_id", brandIds)
    : { data: [] };
  const connections = (brandConnections ?? []).filter(account=>!(account.metadata&&typeof account.metadata==="object"&&!Array.isArray(account.metadata)&&(account.metadata as Record<string,unknown>).brandmindArchived===true));
  const activity = new Set((await Promise.all(brandIds.map(async id=>{const result=await supabase.from("content_items").select("id").eq("brand_id",id).limit(1);return !result.error&&result.data?.length?id:null;}))).filter((id):id is string=>id!==null));

  return (
    <main className="bm-brands-page bm-brand-directory ar-brand-portfolio-visual min-h-[calc(100vh-4.25rem)] bg-[radial-gradient(circle_at_80%_0%,rgba(124,58,237,.13),transparent_30rem),radial-gradient(circle_at_8%_25%,rgba(34,211,238,.06),transparent_25rem)] px-4 py-6 text-white sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1700px]">
        <header className="bm-directory-heading"><div>
            
            {setup&&<p className="mb-2 text-xs font-semibold">Account type · <strong>Brand</strong> · Social accounts</p>}
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">{setup?"Create your first brand":"Brands"}</h1>
            
            <div className="bm-brand-hero-stats">
              <span><strong>{brandIds.length}</strong>{usageSummary?.limits.brands !== null && usageSummary?.limits.brands !== undefined ? ` / ${usageSummary.limits.brands}` : ""} brands</span>
              <span><strong>{connections.filter((account) => account.status === "connected").length}</strong> linked channels</span>
              {usageSummary && <span><strong>{usageSummary.perBrandAccountLimit === null ? "Unlimited" : usageSummary.perBrandAccountLimit}</strong> channels / brand ({usageSummary.planLabel})</span>}
            </div>

          </div>
        </header>

        {params.created === "1" && !creationError && <p role="status" className="ar-phase4-context">Brand created successfully.</p>}
        <div className="bm-brand-management-grid mt-4 grid gap-6 ">
          <details open={setup||brandIds.length===0||Boolean(creationError)} className="bm-brand-create-panel rounded-[26px] border border-white/[0.08] bg-white/[0.025] p-5 shadow-[0_22px_70px_rgba(0,0,0,.14)] sm:p-6">
            <summary className="ar-brand-create-summary"><AppIcon name="plus" size={18}/> Create brand</summary>

            <form action={createBrandAction} className="mt-6 grid gap-4">
              {creationError && <p role="alert" className="text-sm font-semibold">{creationError}</p>}
              {setup && <input type="hidden" name="setup" value="1"/>}
              <Field label="Brand name *"><input name="name" required className={inputClass} placeholder={personal?"Your name or creator brand":"Your business name"} /></Field>
              <Field label="Website (optional)"><input name="websiteUrl" type="url" className={inputClass} placeholder="https://example.com" /></Field>
              <details className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                <summary className="cursor-pointer list-none text-sm font-semibold text-white/75 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
                  <span className="flex items-center justify-between gap-3">
                    More details <span className="text-xs font-medium text-white/35">Optional</span>
                    <span className="inline-flex text-white/45 transition group-open:rotate-180"><AppIcon name="chevron-down" size={15} /></span>
                  </span>
                </summary>
                
                <div className="mt-4 grid gap-4">
                  <TextAreaField label="Mission" name="mission" />
                  <TextAreaField label="Vision" name="vision" />
                  <TextAreaField label="Audience" name="audience" />
                  <TextAreaField label="Positioning" name="positioning" />
                  <TextAreaField label="Tone of voice" name="toneOfVoice" />
                  <Field label="Values"><input name="values" placeholder="e.g. Trust, creativity" className={inputClass} /></Field>
                  <Field label="Content pillars"><input name="contentPillars" placeholder="e.g. Education, stories" className={inputClass} /></Field>
                </div>
              </details>
              <button type="submit" className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_10px_30px_rgba(255,255,255,.07)] transition hover:-translate-y-0.5 hover:bg-zinc-100">
                <AppIcon name="plus" size={16} /> Create brand
              </button>
            </form>
          </details>

          <section className="bm-brand-portfolio">
            <div className="flex items-end justify-between gap-4">
              <div>
                
                <h2 className="mt-1 text-xl font-semibold">Your brands</h2>
              </div>
              <span className="text-xs font-semibold text-white/25">
                {workspaces.reduce((total, workspace) => total + workspace.brands.length, 0)} brands
              </span>
            </div>

            <div className="ar-brand-card-grid ar-portfolio-grid mt-4 grid gap-2">
              {brandIds.length === 0 ? (
                <div className="rounded-[24px] border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/35">
                  No brands yet.
                </div>
              ) : (
                workspaces.flatMap((workspace) =>
                  workspace.brands.map((brand) => {
                    const brandAccounts = connections.filter((account) => account.brand_id === brand.id);
                    const liveAccounts = brandAccounts.filter((account) => account.status === "connected");
                    const platforms = [...new Set(liveAccounts.map((account) => account.platform))];
                    const attention = brandAccounts.length - liveAccounts.length;
                    return (
                    <article key={brand.id} className="bm-brand-portfolio-card group relative overflow-hidden rounded-[24px] border border-white/[0.08] bg-white/[0.025] p-5 transition hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-white/[0.04] hover:shadow-[0_22px_60px_rgba(0,0,0,.18)]">
                      
                      <div className="relative">
                        <div className="flex items-start justify-between gap-4">
                          <div className="bm-brand-avatar flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-300/20 to-cyan-300/10 text-sm font-black">
                            {brand.name.slice(0, 2).toUpperCase()}
                          </div>
                          <span className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/35">
                            {brandDisplayStatus(brand.status,liveAccounts.length>0||activity.has(brand.id))}
                          </span>
                        </div>
                        <h3 className="mt-4 text-lg font-semibold text-white/90">{brand.name}</h3>
                        
                        {brand.website_url && <p className="mt-1 truncate text-sm text-white/30">{brand.website_url}</p>}
                        <div className="bm-brand-connection-line">
                          <span>{liveAccounts.length} linked account{liveAccounts.length === 1 ? "" : "s"}</span>
                          {attention > 0 && <span className="bm-brand-attention">{attention} need attention</span>}
                        </div>
                        <div className="bm-brand-platform-row" aria-label={`Connected platforms for ${brand.name}`}>
                          {platforms.length ? platforms.slice(0, 6).map((platform) => (
                            <span key={platform} className="bm-brand-platform-icon" data-platform={platform} title={platform}>
                              <SocialPlatformIcon platform={platform} size={17}/>
                            </span>
                          )) : <span className="bm-brand-no-platforms">No channels connected</span>}
                        </div>
                        <div className="ar-portfolio-actions">{[{href:"/dashboard/brands/"+brand.id,icon:"layout-grid",label:"Open brand"},{href:"/dashboard/content-studio?brandId="+encodeURIComponent(brand.id),icon:"pencil",label:"Create post"},{href:"/dashboard/brands/"+brand.id+"/social-accounts",icon:"users",label:"Accounts"},{href:"/dashboard/brands/"+brand.id+"/identity",icon:"palette",label:"Identity"}].map(item=><Link href={item.href} key={item.label} title={item.label} aria-label={item.label}><AppIcon name={item.icon} size={19}/></Link>)}</div>
                      </div>
                    </article>
                  );
                  })
                )
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

const inputClass = "rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/20 transition focus:border-violet-300/40 focus:bg-white/[0.05]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-xs font-semibold text-white/55">{label}{children}</label>;
}

function TextAreaField({ label, name }: { label: string; name: string }) {
  return (
    <Field label={label}>
      <textarea name={name} className={`${inputClass} min-h-20 resize-y leading-6`} />
    </Field>
  );
}
