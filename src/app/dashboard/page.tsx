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
      ? supabase.from("content_items").select("id,brand_id,title,caption,status,updated_at,published_at,scheduled_at").in("brand_id", brandIds).order("updated_at", { ascending: false }).limit(30)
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
    {title:"Campaign ideas",detail:"Explore in Ideation Studio",href:"/ideation-studio",icon:"✳"},
    {title:"Accounts",detail:"Manage connected channels",href:"/dashboard/social-accounts",icon:"◎"},
    {title:"Analytics",detail:"Understand performance",href:"/dashboard/analytics",icon:"◒"},
  ];
  const metrics = [
    {label:"Drafts",value:drafts,href:"/dashboard/content?status=draft",icon:"✎",tone:"violet"},
    {label:"Scheduled",value:scheduled,href:"/dashboard/calendar",icon:"▦",tone:"blue"},
    {label:"Published destinations",value:published,href:"/dashboard/content?status=published",icon:"↗",tone:"green"},
    {label:"Needs attention",value:failed,href:"/dashboard/content?status=failed",icon:"!",tone:"pink"},
  ];
  return (
    <div className="bm-dashboard-v4 mx-auto w-full max-w-[1680px] px-4 py-5 sm:px-6 lg:px-8">
      <header className="bm-v4-heading">
        <div><h1>Welcome to BrandMind <span aria-hidden="true">✦</span></h1><p>Plan, create, publish and grow your brands in one place.</p></div>
        <span className="bm-v4-workspace">{activeWorkspace?.name ?? "Workspace"}</span>
      </header>
      <section className="bm-v4-hero" aria-label="Your social growth hub">
        <div className="bm-v4-hero-copy"><p className="bm-v4-eyebrow">YOUR CREATIVE WORKSPACE</p><h2>Your Social Growth Hub</h2><p>From the first idea to your next published post.</p></div>
        <div className="bm-v4-hero-actions"><Link href="/dashboard/content-studio"><span>＋</span>Create Post</Link><Link href="/ideation-studio" target="_blank" rel="noopener noreferrer"><span>▦</span>Plan Content</Link><Link href="/dashboard/calendar"><span>◷</span>Calendar</Link></div>
      </section>
      {brands.length === 0 ? <section className="bm-v4-empty"><h2>Start with your first brand</h2><p>Add a brand to unlock planning, content and publishing.</p><Link href="/dashboard/brands">Create a brand →</Link></section> : <>
      <section className="bm-v4-metrics" aria-label="Publishing metrics from recent content">{metrics.map(m=><Link href={m.href} key={m.label} className={"bm-v4-metric bm-v4-"+m.tone}><span className="bm-v4-metric-icon">{m.icon}</span><span><small>{m.label}</small><strong>{m.value}</strong></span></Link>)}</section>
      <p className="bm-v4-data-note">Publishing counts are based on the 30 most recently updated content items and their destinations, not lifetime analytics.</p>
      <nav className="bm-v4-quick" aria-label="Creative workflow">{quickLinks.map(link=><Link href={link.href} key={link.title}><span className="bm-v4-quick-icon">{link.icon}</span><span><strong>{link.title}</strong><small>{link.detail}</small></span><span className="bm-v4-arrow">›</span></Link>)}</nav>
      <div className="bm-v4-main-grid">
        <section className="bm-v4-panel bm-v4-content">
          <div className="bm-v4-panel-head"><div><h2>Recent Content</h2><p>Latest drafts and published content</p></div><Link href="/dashboard/content">View Library →</Link></div>
          {!items.length ? <div className="bm-v4-empty"><p>No posts yet. Start creating your first piece of content.</p><Link href="/dashboard/content-studio">Create a post →</Link></div> :
          <div className="bm-v4-post-grid">{items.slice(0,4).map(item=><Link key={item.id} href="/dashboard/content" className="bm-v4-post"><div className="bm-v4-post-body"><div className="bm-v4-post-top"><span className="bm-v4-post-indicator" aria-hidden="true">{item.status==="published"?"↗":item.status==="draft"?"✎":"▦"}</span><h3>{item.title || "Untitled content"}</h3></div><p>{item.caption || "No caption added"}</p><div><span className={"bm-v4-status bm-v4-status-"+item.status}>{item.status}</span><time>{formatDate(item.updated_at)}</time></div></div></Link>)}</div>}
        </section>
        <section className="bm-v4-panel bm-v4-calendar">
          <div className="bm-v4-panel-head"><div><h2>Publishing Calendar</h2><p>Next scheduled posts</p></div><Link href="/dashboard/calendar">Open →</Link></div>
          <div className="bm-v4-days">{Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i);return <div key={i} className={i===0?"today":""}><small>{d.toLocaleDateString("en-UG",{weekday:"short"})}</small><strong>{d.getDate()}</strong></div>})}</div>
          <div className="bm-v4-queue">{upcoming.length?upcoming.map(target=>{const item=contentById.get(target.content_id);const account=accountById.get(target.social_account_id);return <div className="bm-v4-queue-item" key={target.id}><span className="bm-v4-queue-icon"><SocialPlatformIcon platform={account?.platform || ""} size={18}/></span><div><strong>{item?.title || "Untitled post"}</strong><small>{account?.platform || "Channel"} · {formatDate(target.scheduled_at)}</small></div></div>}) : <div className="bm-v4-empty"><p>No posts scheduled yet.</p><Link href="/dashboard/calendar">Schedule a post →</Link></div>}</div>
        </section>
      </div>
      <div className="bm-v4-bottom-grid">
        <section className="bm-v4-panel bm-v4-performance"><div className="bm-v4-panel-head"><div><h2>Publishing Activity</h2><p>Last seven days · saved publishing destinations</p></div><Link href="/dashboard/analytics">Analytics →</Link></div>{activityDays.some(day=>day.published>0||day.scheduled>0)
          ? <><div className="bm-v4-bars">{activityDays.map(day=><div key={day.label} className="bm-v4-bar-group"><div className="bm-v4-bar-pair"><span style={{height:`${Math.max(3,(day.published/activityMax)*100)}%`}} title={`${day.published} published`}/><span style={{height:`${Math.max(3,(day.scheduled/activityMax)*100)}%`}} title={`${day.scheduled} scheduled`}/></div><small>{day.label}</small></div>)}</div><p className="bm-v4-legend"><span>● Published</span><span>● Scheduled</span></p></>
          : <div className="bm-v4-activity-empty"><p>No publishing activity in the past seven days.</p><Link href="/dashboard/analytics">Review analytics →</Link></div>}</section>
        <section className="bm-v4-panel bm-v4-next"><div className="bm-v4-panel-head"><div><h2>Next Steps</h2><p>Keep your content moving</p></div></div><Link href="/ideation-studio" target="_blank" rel="noopener noreferrer">✳ Develop your ideas <span>›</span></Link><Link href="/dashboard/content-studio">✎ Prepare a new post <span>›</span></Link><Link href="/dashboard/calendar">▦ Review your schedule <span>›</span></Link>{failed>0&&<Link href="/dashboard/content?status=failed">! Review failed destinations <span>›</span></Link>}</section>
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
