import { redirect } from "next/navigation";
import PostCardMedia from "@/components/post-card-media";
import { groupPostsByDay } from "@/lib/content/group-posts-by-day";
import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

export default async function DashboardPage() {
  const supabase = await createClient();
  const workspaces = await listMyWorkspacesAndBrands();
  if (!workspaces.some(workspace => workspace.brands.length > 0)) {
    const { data } = await supabase.auth.getUser();
    const segment = data.user?.user_metadata?.arstar_onboarding_segment;
    if (data.user && segment !== "personal" && segment !== "business") redirect("/dashboard/onboarding");
    const interest=data.user?.user_metadata?.arstar_plan_interest;
    if(data.user&&!(interest==="free"||interest==="pro"||interest==="plus"||interest==="custom"))redirect("/dashboard/onboarding?step=plan");
    if(data.user)redirect("/dashboard/brands?setup=1");
  }
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const brandIds = brands.map((brand) => brand.id);

  const [{ data: accounts }, { data: contentItems }] = await Promise.all([
    brandIds.length
      ? supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,metadata").in("brand_id", brandIds)
      : Promise.resolve({ data: [] }),
    brandIds.length
      ? supabase.from("content_items").select("id,brand_id,title,caption,media_urls,status,updated_at,published_at,scheduled_at").in("brand_id", brandIds).order("updated_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  const allAccounts = accounts ?? [];
  const connectedAccounts = allAccounts.filter(account => account.status === "connected" && account.metadata?.brandmindArchived !== true);
  const accountIds = allAccounts.map((account) => account.id);
  const contentIds = (contentItems ?? []).map((item) => item.id);

  const { data: targets } = accountIds.length && contentIds.length
    ? await supabase.from("content_targets").select("id,content_id,social_account_id,status,scheduled_at,published_at,last_error").in("social_account_id", accountIds).in("content_id", contentIds).order("scheduled_at", { ascending: true, nullsFirst: false })
    : { data: [] };

  // Recovery counts must cover the entire active workspace, not just the last 30 content items.
  const cutoff = new Date(Date.now()-10*60_000).toISOString();
  const [uncertainResult, failedResult] = brandIds.length ? await Promise.all([
    supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",brandIds).eq("status","publishing").lte("updated_at",cutoff),
    supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",brandIds).eq("status","failed")
  ]) : [{count:0,error:null},{count:0,error:null}];
  const recoveryUnavailable=Boolean(uncertainResult.error||failedResult.error||uncertainResult.count===null||failedResult.count===null);
  const uncertainDestinations=uncertainResult.count??0;
  const failedDestinations=failedResult.count??0;

  const items = contentItems ?? [];
  const targetRows = targets ?? [];
  const drafts = items.filter((item) => item.status === "draft").length;
  const scheduled = new Set(targetRows.filter((target) => target.status === "queued" && target.scheduled_at).map(target => target.content_id)).size;
  const published = new Set(targetRows.filter((target) => target.status === "published").map(target => target.content_id)).size;
  const failed = new Set(targetRows.filter((target) => target.status === "failed").map(target => target.content_id)).size;
  const upcoming = targetRows.filter((target) => target.status === "queued" && target.scheduled_at && new Date(target.scheduled_at) >= new Date()).slice(0, 5);
  const contentById = new Map(items.map((item) => [item.id, item]));
  const accountById = new Map(allAccounts.map((account) => [account.id, account]));
  const brandById = new Map(brands.map((brand) => [brand.id, brand]));
  const platformNames: Record<string,string> = {facebook:"Facebook",instagram:"Instagram",linkedin:"LinkedIn",x:"X",bluesky:"Bluesky",threads:"Threads",tiktok:"TikTok",youtube:"YouTube"};
  const metrics = [
    {label:"Drafts",value:drafts,href:"/dashboard/content?status=draft"},
    {label:"Scheduled",value:scheduled,href:"/dashboard/calendar"},
    {label:"Published",value:published,href:"/dashboard/content?status=published"},
    {label:"Failed",value:failed,href:"/dashboard/content?status=failed"}
  ];
  return (
    <div className="bm-operational-home">
      <div className="bm-oh-heading">
        <div><h1>Overview</h1></div>
        <Link className="bm-oh-primary" href={brands.length ? "/dashboard/social-accounts" : "/dashboard/brands?setup=1"}>{brands.length ? "Connect socials" : "Create your first brand"}</Link>
        {connectedAccounts.length > 0 && <Link href="/dashboard/content-studio">New post</Link>}
      </div>
      <section className="ar-quick-tools" aria-label="Quick tools">{[{label:"Create post",href:"/dashboard/content-studio"},{label:"Plan Studio",href:"/ideation-studio"},{label:"Design Studio",href:"/dashboard/design-studio"},{label:"Analytics",href:"/dashboard/analytics"}].map(tool=><Link className="ar-tool-tile" key={tool.href} href={tool.href}><strong>{tool.label}</strong></Link>)}<Link className="ar-all-tools" href="/dashboard/tools">All tools</Link></section>
      {!brands.length ? <section className="bm-oh-panel"><h2>Get started</h2><p>Create a brand to connect your social channels.</p><Link href="/dashboard/brands?setup=1">Create a brand</Link></section> : <>
        <div className="bm-oh-summary">
          <div className="bm-oh-section-title"><h2>Publishing overview</h2><span>Last 30 posts</span></div>
          <div className="bm-oh-metrics">{metrics.map(m=><Link href={m.href} key={m.label}><span>{m.label}</span><strong className={m.label==="Failed"&&m.value?"bm-oh-error":undefined}>{m.value}</strong></Link>)}</div>
        </div>
        {(recoveryUnavailable||uncertainDestinations>0||failedDestinations>0)&&<div className="bm-oh-alert" role="status"><span>{recoveryUnavailable?"Publishing recovery counts unavailable.":`${uncertainDestinations} to check · ${failedDestinations} failed`}</span><Link href="/dashboard/publishing/recovery">Review posts</Link></div>}
        <div className="bm-oh-grid">
          <section className="bm-oh-panel ar-overview-posts">
            <div className="bm-oh-section-title"><h2>Recent posts</h2><Link href="/dashboard/content">All posts</Link></div>
            {items.length?<div className="ar-post-groups">{groupPostsByDay(items.slice(0,18),item=>item.updated_at).map(group=><section key={group.key} className="ar-post-day"><h3>{group.label}</h3><div className="ar-post-grid">{group.items.map(item=><Link key={item.id} href={`/dashboard/content-studio?contentId=${encodeURIComponent(item.id)}`} className="ar-post-summary"><PostCardMedia media={item.media_urls}/><div className="ar-post-meta"><span>{brandById.get(item.brand_id)?.name??"Brand"}</span><span className="bm-oh-status" data-status={item.status}>{item.status}</span></div><strong>{item.title||"Untitled post"}</strong><p>{item.caption||"No caption"}</p><small>{formatDate(item.updated_at)}</small></Link>)}</div></section>)}</div>:<div className="bm-oh-empty"><p>No posts yet.</p><Link href="/dashboard/content-studio">Create a post</Link></div>}
          </section>
          <div className="bm-oh-right ar-overview-secondary">
            <section className="bm-oh-panel">
              <div className="bm-oh-section-title"><h2>Upcoming posts</h2><Link href="/dashboard/calendar">Calendar</Link></div>
              {upcoming.length?<div className="bm-oh-queue">{upcoming.map(target=>{
                const item=contentById.get(target.content_id);const account=accountById.get(target.social_account_id);
                return <div className="bm-oh-channel" key={target.id}><SocialPlatformIcon platform={account?.platform||""} size={18}/><div><strong>{item?.title||"Untitled post"}</strong><small>{formatDate(target.scheduled_at)} · {platformNames[account?.platform||""]||account?.platform||"Channel"}</small></div></div>;
              })}</div>:<div className="bm-oh-empty"><p>No upcoming posts.</p><Link href="/dashboard/calendar">Open calendar</Link></div>}
            </section>
            <section className="bm-oh-panel">
              <div className="bm-oh-section-title"><h2>Connected channels <span>({connectedAccounts.length})</span></h2><Link href="/dashboard/social-accounts">Manage</Link></div>
              {connectedAccounts.length?connectedAccounts.slice(0,8).map(account=><div className="bm-oh-channel" key={account.id}><SocialPlatformIcon platform={account.platform} size={18}/><div><strong>{account.account_name||account.username||platformNames[account.platform]||account.platform}</strong><small>{brandById.get(account.brand_id)?.name??"Brand"} · {platformNames[account.platform]||account.platform}</small></div><span className="bm-oh-connected" title="Connected" aria-label="Connected"/></div>):<div className="bm-oh-empty"><p>No connected channels.</p><Link href="/dashboard/social-accounts">Connect a channel</Link></div>}
            </section>
          </div>
        </div>
        <section className="bm-oh-panel bm-oh-brands"><div className="bm-oh-section-title"><h2>Brands</h2><Link href="/dashboard/brands">Manage brands</Link></div><div className="bm-oh-brand-list">{brands.map(brand=><Link key={brand.id} href={`/dashboard/brands/${encodeURIComponent(brand.id)}`}><span aria-hidden="true">{brand.name.slice(0,2).toUpperCase()}</span><div><strong>{brand.name}</strong><small>{connectedAccounts.filter(a=>a.brand_id===brand.id).length} connected channels</small></div></Link>)}</div></section>
      </>}
    </div>
  );
}
function formatDate(value:string|null){if(!value)return "—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":new Intl.DateTimeFormat("en-UG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Kampala"}).format(date)+" EAT";}
