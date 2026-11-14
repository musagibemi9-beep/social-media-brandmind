import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "Account";
  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brands = activeWorkspace?.brands ?? [];
  const brandIds = brands.map((brand) => brand.id);

  const [{ data: accounts }, { data: contentItems }] = await Promise.all([
    brandIds.length
      ? supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status").in("brand_id", brandIds)
      : Promise.resolve({ data: [] }),
    brandIds.length
      ? supabase.from("content_items").select("id,brand_id,title,caption,media_urls,status,updated_at,published_at,scheduled_at").in("brand_id", brandIds).order("updated_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  const allAccounts = accounts ?? [];
  const connectedAccounts = allAccounts.filter((account) => account.status === "connected");
  const accountIds = allAccounts.map((account) => account.id);
  const contentIds = (contentItems ?? []).map((item) => item.id);

  const { data: targets } = accountIds.length && contentIds.length
    ? await supabase.from("content_targets").select("id,content_id,social_account_id,status,scheduled_at,published_at,last_error").in("social_account_id", accountIds).in("content_id", contentIds).order("scheduled_at", { ascending: true, nullsFirst: false })
    : { data: [] };

  const items = contentItems ?? [];
  const targetRows = targets ?? [];
  const drafts = items.filter((item) => item.status === "draft").length;
  const scheduled = targetRows.filter((target) => target.status === "queued" && target.scheduled_at).length;
  const published = targetRows.filter((target) => target.status === "published").length;
  const failed = targetRows.filter((target) => target.status === "failed").length;
  const upcoming = targetRows.filter((target) => target.status === "queued" && target.scheduled_at && new Date(target.scheduled_at) >= new Date()).slice(0, 5);
  const contentById = new Map(items.map((item) => [item.id, item]));
  const accountById = new Map(allAccounts.map((account) => [account.id, account]));
  const brandById = new Map(brands.map((brand) => [brand.id, brand]));
  const linkedPlatforms = [...new Set(connectedAccounts.map((account) => account.platform))];
  const platformNames: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn", x: "X", bluesky: "Bluesky", threads: "Threads", tiktok: "TikTok", youtube: "YouTube" };
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = date.toDateString();
    return {
      label: date.toLocaleDateString("en-UG", { month: "short", day: "numeric" }),
      published: targetRows.filter((target) => target.status === "published" && target.published_at && new Date(target.published_at).toDateString() === key).length,
      scheduled: targetRows.filter((target) => target.scheduled_at && new Date(target.scheduled_at).toDateString() === key).length,
    };
  });
  const activityMax = Math.max(1, ...activityDays.flatMap((day) => [day.published, day.scheduled]));
  const chartPoints = (key: "published" | "scheduled") => activityDays.map((day, index) => {
    const x = 12 + index * 96;
    const y = 104 - (day[key] / activityMax) * 82;
    return `${x},${y}`;
  }).join(" ");

  const quickLinks = [
    {title:"Ideas",detail:"",href:"/ideation-studio",icon:"✳"},
    {title:"Accounts",detail:"",href:"/dashboard/social-accounts",icon:"◎"},
    {title:"Analytics",detail:"",href:"/dashboard/analytics",icon:"◒"},
  ];
  const metrics = [
    {label:"Drafts",value:drafts,href:"/dashboard/content?status=draft",icon:"✎",tone:"violet"},
    {label:"Scheduled",value:scheduled,href:"/dashboard/calendar",icon:"▦",tone:"blue"},
    {label:"Published",value:published,href:"/dashboard/content?status=published",icon:"↗",tone:"green"},
    {label:"Failed",value:failed,href:"/dashboard/content?status=failed",icon:"!",tone:"pink"},
  ];
  return (
    <div className="bm-dashboard-v4 mx-auto w-full max-w-[1680px] px-4 py-5 sm:px-6 lg:px-8">
      <header className="bm-v4-heading">
        <div><h1>Overview <span aria-hidden="true">✦</span></h1></div>
        <span className="bm-v4-workspace">{activeWorkspace?.name ?? "Workspace"}</span>
      </header>
      <section className="bm-v4-hero bm-command-hero" aria-label="All-in-one social media workspace">
        <div className="bm-command-intro">
          <span className="bm-command-eyebrow"><span className="bm-command-spark" aria-hidden="true">✦</span> SOCIAL COMMAND CENTER</span>
          <h2>Every brand. <span>Every channel.</span><br />One place.</h2>
          <p>Create, schedule and track content while keeping brands separate.</p>
          <div className="bm-command-facts" aria-label="Current workspace activity">
            <span><strong>{brands.length}</strong> brand{brands.length === 1 ? "" : "s"}</span>
            <span><strong>{connectedAccounts.length}</strong> connected account{connectedAccounts.length === 1 ? "" : "s"}</span>
            <span><strong>{linkedPlatforms.length}</strong> network{linkedPlatforms.length === 1 ? "" : "s"}</span>
          </div>
          <div className="bm-v4-hero-actions bm-command-actions">
            <Link href="/dashboard/content-studio"><span>＋</span>Create post</Link>
            <Link href="/dashboard/social-accounts"><span>◎</span>Connect accounts</Link>
            <Link href="/dashboard/brands"><span>◈</span>Brands</Link>
          </div>
        </div>
        <div className="bm-command-network-panel">
          <div className="bm-command-panel-top"><span>YOUR NETWORKS</span><span className="bm-command-live-dot" aria-label="Live account summary" /></div>
          <div className="bm-command-network-icons">
            {linkedPlatforms.length ? linkedPlatforms.slice(0, 8).map((platform) => (
              <Link key={platform} href="/dashboard/social-accounts" title={platformNames[platform] ?? platform}
                data-platform={platform} className="bm-command-platform-icon">
                <SocialPlatformIcon platform={platform} size={25} />
              </Link>
            )) : <p>No channels connected yet.</p>}
          </div>
          <div className="bm-command-panel-footer">
            <span>{linkedPlatforms.length ? "Connected to this workspace" : "Start with your first channel"}</span>
            <Link href="/dashboard/social-accounts">Manage <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </section>
      {brands.length === 0 ? <section className="bm-v4-empty"><h2>Create your first brand</h2><Link href="/dashboard/brands">Create a brand →</Link></section> : <>
      <section className="bm-home-brands" aria-label="Manage brands separately">
        <div className="bm-home-brands-header"><h2>Brand spaces</h2><Link href="/dashboard/brands">View all →</Link></div>
        <div className="bm-home-brand-rail">
          {brands.slice(0, 6).map((brand) => {
            const brandLinked = connectedAccounts.filter((account) => account.brand_id === brand.id);
            const brandPlatforms = [...new Set(brandLinked.map((account) => account.platform))];
            return <Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(brand.id)}`} key={brand.id}
              className="bm-home-brand-chip" title={`Open accounts for ${brand.name}`}>
              <span className="bm-home-brand-avatar" aria-hidden="true">{brand.name.slice(0, 2).toUpperCase()}</span>
              <span className="bm-home-brand-info"><strong>{brand.name}</strong><small>{brandLinked.length} linked · {brandPlatforms.length} network{brandPlatforms.length === 1 ? "" : "s"}</small></span>
              <span className="bm-home-brand-arrow" aria-hidden="true">↗</span>
            </Link>;
          })}
          <Link href="/dashboard/brands" className="bm-home-brand-add"><span aria-hidden="true">＋</span><span>Add brand</span></Link>
        </div>
      </section>
      <section className="bm-v4-metrics" aria-label="Publishing metrics from recent content">{metrics.map(m=><Link href={m.href} key={m.label} className={"bm-v4-metric bm-v4-"+m.tone}><span className="bm-v4-metric-icon">{m.icon}</span><span><small>{m.label}</small><strong>{m.value}</strong></span></Link>)}</section>
      <details className="bm-v4-data-note"><summary className="cursor-pointer">About these numbers</summary><p className="mt-1">Based on the latest 30 posts and their destinations, not lifetime analytics.</p></details>
      <nav className="bm-v4-quick" aria-label="Creative workflow">{quickLinks.map(link=><Link href={link.href} key={link.title}><span className="bm-v4-quick-icon">{link.icon}</span><span><strong>{link.title}</strong></span><span className="bm-v4-arrow">›</span></Link>)}</nav>
      <div className="bm-v4-main-grid">
        <section className="bm-v4-panel bm-v4-content">
          <div className="bm-v4-panel-head"><div><h2>Recent posts</h2></div><Link href="/dashboard/content">View Library →</Link></div>
          {!items.length ? <div className="bm-v4-empty"><p>No posts yet.</p><Link href="/dashboard/content-studio">Create a post →</Link></div> :
          <div className="bm-v4-post-grid">{items.slice(0,4).map(item=>{
            const thumbnail = Array.isArray(item.media_urls) ? item.media_urls.find((url): url is string => typeof url === "string" && /^https:\/\//i.test(url) && /\.(?:png|jpe?g|webp)(?:\?|$)/i.test(url)) : undefined;
            return <Link key={item.id} href={`/dashboard/content-studio?contentId=${encodeURIComponent(item.id)}`} className="bm-v4-post bm-visual-recent-post">
              {thumbnail ? <img src={thumbnail} alt="" loading="lazy" className="bm-recent-post-thumb" /> : <span className="bm-recent-post-fallback" aria-hidden="true">✎</span>}
              <div className="bm-v4-post-body">
                <div className="bm-v4-post-top"><h3>{item.title || "Untitled content"}</h3></div>
                <p>{item.caption || "No caption added"}</p>
                <div className="bm-recent-post-meta"><span className={"bm-v4-status bm-v4-status-"+item.status}>{item.status}</span><span>{brandById.get(item.brand_id)?.name ?? "Brand"}</span><time>{formatDate(item.updated_at)}</time></div>
              </div>
            </Link>;
          })}</div>}
        </section>
        <section className="bm-v4-panel bm-v4-calendar">
          <div className="bm-v4-panel-head"><div><h2>Calendar</h2></div><Link href="/dashboard/calendar">Open →</Link></div>
          <div className="bm-v4-days">{Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i);return <div key={i} className={i===0?"today":""}><small>{d.toLocaleDateString("en-UG",{weekday:"short"})}</small><strong>{d.getDate()}</strong></div>})}</div>
          <div className="bm-v4-queue">{upcoming.length?upcoming.map(target=>{const item=contentById.get(target.content_id);const account=accountById.get(target.social_account_id);return <div className="bm-v4-queue-item" key={target.id}><span className="bm-v4-queue-icon"><SocialPlatformIcon platform={account?.platform || ""} size={18}/></span><div><strong>{item?.title || "Untitled post"}</strong><small>{account?.platform || "Channel"} · {formatDate(target.scheduled_at)}</small></div></div>}) : <div className="bm-v4-empty"><p>Nothing scheduled.</p><Link href="/dashboard/calendar">Schedule a post →</Link></div>}</div>
        </section>
      </div>
      <div className="bm-v4-bottom-grid">
        <section className="bm-v4-panel bm-v4-performance"><div className="bm-v4-panel-head"><div><h2>Activity · 7 days</h2></div><Link href="/dashboard/analytics">Analytics →</Link></div>{activityDays.some(day=>day.published>0||day.scheduled>0)
          ? <><div className="bm-v4-bars">{activityDays.map(day=><div key={day.label} className="bm-v4-bar-group"><div className="bm-v4-bar-pair"><span style={{height:`${Math.max(3,(day.published/activityMax)*100)}%`}} title={`${day.published} published`}/><span style={{height:`${Math.max(3,(day.scheduled/activityMax)*100)}%`}} title={`${day.scheduled} scheduled`}/></div><small>{day.label}</small></div>)}</div><p className="bm-v4-legend"><span>● Published</span><span>● Scheduled</span></p></>
          : <div className="bm-v4-activity-empty"><p>No activity yet.</p><Link href="/dashboard/analytics">Review analytics →</Link></div>}</section>
        <section className="bm-v4-panel bm-v4-next"><div className="bm-v4-panel-head"><div><h2>Quick actions</h2></div></div><Link href="/ideation-studio" target="_blank" rel="noopener noreferrer">✳ Ideas <span>›</span></Link><Link href="/dashboard/content-studio">✎ New post <span>›</span></Link><Link href="/dashboard/calendar">▦ Schedule <span>›</span></Link>{failed>0&&<Link href="/dashboard/content?status=failed">! Fix failed posts <span>›</span></Link>}</section>
      </div>
      </>}
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-UG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function StatusPill({ status }: { status: string }) {
  const labels: Record<string, string> = {
    draft: "Draft",
    queued: "Scheduled",
    published: "Published",
    failed: "Failed",
    publishing: "Publishing",
  };
  return <span className="inline-flex w-fit items-center rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 py-1 text-[10px] font-semibold capitalize text-white/45">{labels[status] || status}</span>;
}

function MetricCard({ label, value, href, accent }: { label: string; value: string; href: string; accent: "violet"|"cyan"|"pink"|"amber" }) {
  const styles = {
    violet: { icon: "✎", tone: "violet", detail: "Ready to refine" },
    cyan: { icon: "▦", tone: "blue", detail: "Queued for publishing" },
    pink: { icon: "↗", tone: "teal", detail: "Published destinations" },
    amber: { icon: "!", tone: "coral", detail: "Failed destinations" },
  }[accent];
  return (
    <Link href={href} className={`bm-metric-card bm-metric-card--${styles.tone} group relative flex min-h-[116px] items-center gap-3 overflow-hidden rounded-[20px] border p-4 transition duration-200 hover:-translate-y-0.5 sm:p-5`}>
      <span className="bm-metric-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-bold" aria-hidden="true">{styles.icon}</span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-xs font-semibold">{label}</span>
        <span className="mt-1 block text-[30px] font-bold leading-none tracking-tight tabular-nums">{value}</span>
        <span className="mt-2 block truncate text-[10px] font-medium">{styles.detail}</span>
      </span>
      <span className="bm-metric-spark" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      <span className="absolute right-3 top-3 text-xs opacity-0 transition group-hover:opacity-70" aria-hidden="true">↗</span>
    </Link>
  );
}

function ActionLink({ href, label, icon }: { href: string; label: string; icon: string }) {
  return <Link href={href} className="group flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3.5 text-sm font-semibold text-white/75 transition hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-white/[0.05]"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.07] text-white/70">{icon}</span>{label}<span className="ml-auto text-white/20 transition group-hover:text-white/60">→</span></Link>;
}

function platformMark(platform: string) {
  if (platform === "instagram") return "◎";
  if (platform === "facebook") return "f";
  if (platform === "linkedin") return "in";
  if (platform === "tiktok") return "♪";
  if (platform === "x") return "𝕏";
  if (platform === "pinterest") return "P";
  if (platform === "bluesky") return "✦";
  return "•";
}
