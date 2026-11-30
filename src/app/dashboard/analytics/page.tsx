import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import { getLatestSocialPerformance, getSocialAnalyticsHealth, getTopContentPerformance } from "@/lib/analytics/social-performance";
import { getBlueskyFollowerTrends } from "@/lib/analytics/profile-stats";
import { evaluatePublishingQueueHealth } from "@/lib/operations/publishing-queue-health";
import { createAdminClient } from "@/lib/supabase/admin";
import AnalyticsSyncButton from "./analytics-sync-button";
import ImportedChannelReport from "@/components/imported-channel-report";
import PostCardMedia from "@/components/post-card-media";
import AnalyticsExport from "@/components/analytics-export";
import { topBestTimeSlots, type BestTimeRow } from "@/lib/growth/growth-validation";

type ContentItem = { id: string; status: string; platform: string | null; created_at: string; published_at: string | null };
type SocialAccount = { id: string; platform: string; account_name: string | null; username: string | null; status: string; metadata: Record<string, unknown> | null };
type ContentTarget = { id: string; status: string; content_id: string; social_account_id: string; published_at: string | null; scheduled_at: string | null; updated_at: string | null };
type LearningEvent = { event_type: string; feedback_text: string | null; metadata: unknown; created_at: string };

const platformMark = (platform: string) => ({ instagram: "◎", facebook: "f", linkedin: "in", tiktok: "♪", x: "𝕏", bluesky: "✦", pinterest: "P" }[platform] ?? "•");
const palette = ["#8b5cf6", "#06b6d4", "#f97316", "#ec4899", "#84cc16", "#f59e0b", "#3b82f6"];
const currentTimestampMs = () => Date.now();

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ brand?: string;period?:string;rank?:string }> }) {
  const params = await searchParams;
  const period=params.period==="7"?7:params.period==="90"?90:30;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Authentication required.</main>;

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const availableBrands = (activeWorkspace?.brands ?? []).filter(brand=>brand.status!=="archived");
  const selectedBrand = availableBrands.find((brand) => brand.id === params.brand) ?? availableBrands[0] ?? null;
  const brandIds = selectedBrand ? [selectedBrand.id] : [];
  const [{ data: items, error }, { data: rawAccounts }, { data: learningRows }] = await Promise.all([
    brandIds.length ? supabase.from("content_items").select("id,status,platform,created_at,published_at").in("brand_id", brandIds) : Promise.resolve({ data: [], error: null }),
    brandIds.length ? supabase.from("social_accounts").select("id,platform,account_name,username,status,metadata").in("brand_id", brandIds) : Promise.resolve({ data: [] }),
    brandIds.length ? supabase.from("brandmind_learning_events").select("event_type,feedback_text,metadata,created_at").in("brand_id", brandIds).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
  // Historical posts are kept separate from BrandMind publishing jobs.
  // Only show available metrics; an absent provider metric is not zero.
  type Archived = {id:string;social_account_id:string;caption:string|null;media_url:string|null;permalink:string|null;platform:string;brand_id:string;published_at:string|null;synced_at:string|null;metrics:Record<string,unknown>|null};
  const {data:archivedRows, error:archiveError} = brandIds.length
    ? await supabase.from("social_post_archive")
        .select("id,social_account_id,caption,media_url,permalink,platform,brand_id,published_at,synced_at,metrics")
        .in("brand_id",brandIds).order("published_at",{ascending:false}).limit(1000)
    : {data:[],error:null};
  const archived = (archivedRows ?? []) as Archived[];
  const measurable = (value:unknown):number|null => typeof value==="number"&&Number.isFinite(value)&&value>=0?value:null;
  const archivedByPlatform = [...new Set(archived.map((row)=>row.platform))].sort().map(platform=>{
    const rows=archived.filter(row=>row.platform===platform);
    const sum=(field:string)=>rows.reduce((acc,row)=>{
      const value=measurable(row.metrics?.[field]);if(value!==null){acc.total+=value;acc.available+=1}return acc;
    },{total:0,available:0});
    return {platform,posts:rows.length,likes:sum("likes"),comments:sum("comments"),shares:sum("shares"),views:sum("views")};
  });
  const nowTs = currentTimestampMs();
  const archiveSince=nowTs-period*86400000;
  const periodArchive=archived.filter(row=>row.published_at&&Date.parse(row.published_at)>=archiveSince&&Date.parse(row.published_at)<=nowTs);
  const rankMetric=params.rank==="comments"?"comments":"likes";
  const topImported=[...periodArchive].filter(row=>measurable(row.metrics?.[rankMetric])!==null).sort((a,b)=>(measurable(b.metrics?.[rankMetric])??0)-(measurable(a.metrics?.[rankMetric])??0)).slice(0,5);
  const all = (items ?? []) as ContentItem[];
  const accounts = ((rawAccounts ?? []) as SocialAccount[]).filter((account) =>
    !(account.metadata?.brandmindArchived === true)
  );
  // Provider metrics are fetched through a privileged server-only client. On
  // preview deployments without that secret, keep user-scoped workflow analytics
  // available rather than rendering a 500 page or inventing zero reach.
  const providerBackendConfigured = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const providerResults = providerBackendConfigured
    ? await Promise.allSettled([
        getLatestSocialPerformance({ brandIds, days: period }),
        getSocialAnalyticsHealth({ brandIds }),
        getTopContentPerformance({ brandIds, days: period, limit: 6 }),
        getBlueskyFollowerTrends({ brandIds, days: 30 }),
      ] as const)
    : null;
  const blankPerformance: Awaited<ReturnType<typeof getLatestSocialPerformance>> = {
    totals:{ impressions:0,reach:0,likes:0,comments:0,shares:0,saves:0,clicks:0,videoViews:0 },
    engagementRate:null,postsWithMetrics:0,lastSyncedAt:null,latest:[],
  };
  const blankHealth: Awaited<ReturnType<typeof getSocialAnalyticsHealth>> = {
    summary:{ready:0,permissionRequired:0,error:0,unsupported:0,unchecked:0},accounts:[],
  };
  const blankIntelligence: Awaited<ReturnType<typeof getTopContentPerformance>> = {
    periodDays:period,measuredPosts:0,topByEngagements:[],topByReach:[],topByVideoViews:[],
  };
  const performance = providerResults?.[0]?.status === "fulfilled" ? providerResults[0].value : blankPerformance;
  const analyticsHealth = providerResults?.[1]?.status === "fulfilled" ? providerResults[1].value : blankHealth;
  const performanceIntelligence = providerResults?.[2]?.status === "fulfilled" ? providerResults[2].value : blankIntelligence;
  const blueskyFollowerTrends = providerResults?.[3]?.status === "fulfilled" ? providerResults[3].value : [];
  const providerAnalyticsUnavailable = !providerResults || providerResults.some(result=>result.status==="rejected");
  const accountNames=new Map(accounts.map(a=>[a.id,a.account_name||a.username||a.platform]));
  const importedChannels=[...new Set(periodArchive.map(r=>r.social_account_id))].map(id=>{
    const rows=periodArchive.filter(r=>r.social_account_id===id);
    const sum=(field:string)=>{const values=rows.flatMap(r=>{const v=measurable(r.metrics?.[field]);return v===null?[]:[v]});return values.length?values.reduce((a,b)=>a+b,0):null};
    return {id,name:accountNames.get(id)??rows[0].platform,platform:rows[0].platform,posts:rows.length,likes:sum("likes"),comments:sum("comments"),shares:sum("shares"),views:sum("views")};
  });
  const contentIds = all.map((item) => item.id);
  const accountIds = accounts.map((account) => account.id);
  const [{ data: rawTargets }, { data: bestTimeRows }] = await Promise.all([
    contentIds.length && accountIds.length
      ? supabase.from("content_targets").select("id,status,content_id,social_account_id,published_at,scheduled_at,updated_at").in("content_id", contentIds).in("social_account_id", accountIds)
      : Promise.resolve({ data: [] }),
    brandIds.length
      ? supabase.from("arstar_best_times").select("brand_id,platform,dow,hour,published_posts").in("brand_id", brandIds).order("published_posts", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
  ]);
  const topSlots = topBestTimeSlots((bestTimeRows ?? []) as BestTimeRow[], 6);
  const targets = (rawTargets ?? []) as ContentTarget[];
  const learningEvents = (learningRows ?? []) as LearningEvent[];
  const count = (status: string) => all.filter((item) => item.status === status).length;
  const platforms = [...new Set(accounts.map((account) => account.platform))].sort();
  const published = all.filter((item) => item.status === "published");
  const now = new Date();
  const publishedThisMonth = published.filter((item) => {
    const date = item.published_at ? new Date(item.published_at) : null;
    return !!date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  }).length;
  const feedbackEvents = learningEvents.filter((event) => event.event_type === "feedback" && typeof event.feedback_text === "string" && event.feedback_text.trim());
  const positiveFeedback = feedbackEvents.filter((event) => {
    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata as Record<string, unknown> : {};
    return metadata.feedbackCategory === "positive";
  }).length;
  const negativeFeedback = feedbackEvents.filter((event) => {
    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata as Record<string, unknown> : {};
    return metadata.feedbackCategory === "negative";
  }).length;
  const publishedTargets = targets.filter((target) => target.status === "published").length;
  const failedTargets = targets.filter((target) => target.status === "failed").length;
  const queuedTargets = targets.filter((target) => target.status === "queued").length;
  const activeQueueIssues = evaluatePublishingQueueHealth(targets);
  const overdueTargets = activeQueueIssues.filter((issue) => issue.kind === "overdue");
  const stalledTargets = activeQueueIssues.filter((issue) => issue.kind === "stalled");
  // Worker heartbeat status is shared operational metadata, not account credentials.
  let publishingHeartbeat: { status:string|null;last_succeeded_at:string|null } | null = null;
  if(providerBackendConfigured){
    try{
      const {data}=await createAdminClient()
        .from("operational_heartbeats")
        .select("status,last_succeeded_at")
        .eq("worker_key","publishing-processor")
        .maybeSingle();
      publishingHeartbeat=data;
    }catch{
      // An unavailable operations read must not break user-scoped analytics.
    }
  }
  const publishingWorkerLastSuccess = publishingHeartbeat?.last_succeeded_at ?? null;
  const publishingWorkerFresh = publishingWorkerLastSuccess
    ? currentTimestampMs() - Date.parse(publishingWorkerLastSuccess) < 5 * 60 * 1000
    : false;
  const statusParts = [
    { label: "Published", value: publishedTargets, color: "#10b981" },
    { label: "Queued", value: queuedTargets, color: "#06b6d4" },
    { label: "Failed", value: failedTargets, color: "#f43f5e" },
  ];
  const totalTargetStates = statusParts.reduce((sum, item) => sum + item.value, 0);
  let donutCursor = 0;
  const donutStops = statusParts.map((part) => {
    const start = donutCursor;
    donutCursor += totalTargetStates ? (part.value / totalTargetStates) * 100 : 0;
    return `${part.color} ${start}% ${donutCursor}%`;
  }).join(", ");
  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const key = date.toDateString();
    const created = all.filter((item) => new Date(item.created_at).toDateString() === key).length;
    const sent = targets.filter((target) => target.published_at && new Date(target.published_at).toDateString() === key).length;
    return { label: date.toLocaleDateString("en", { weekday: "short" }), created, sent };
  });
  const maxActivity = Math.max(1, ...weeklyActivity.map((day) => day.created + day.sent));
  const performanceEngagements = performance.totals.likes + performance.totals.comments + performance.totals.shares + performance.totals.saves + performance.totals.clicks;
  const fieldCount=(field:string)=>performance.latest.filter(row=>typeof row[field]==="number"&&Number.isFinite(row[field])&&Number(row[field])>=0).length;
  const measuredField=(field:string)=>fieldCount(field)>0;
  const coverage=(field:string)=>measuredField(field)?`${fieldCount(field)} of ${performance.postsWithMetrics} measured posts`:"No supported synced data";
  const compactNumber = (value: number) => new Intl.NumberFormat("en", { notation: value >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);

  return (
    <main className="bm-analytics bm-report-workspace ar-insights-v2 min-h-[calc(100vh-4.25rem)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="bm-analytics-inner mx-auto max-w-[1700px]">
        <nav className="bm-analytics-breadcrumb" aria-label="Breadcrumb">
          <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span><span aria-current="page">Analytics</span>
          <Link href="/dashboard/calendar" className="bm-analytics-breadcrumb-calendar">Calendar</Link>
        </nav>
        <header className="bm-report-heading">
          <div><h1>Insights</h1><p>{selectedBrand?.name ?? "Choose a brand"} · Free performance analytics</p></div>
          <div className="bm-report-actions"><Link href={"/dashboard/community"+(selectedBrand?"?brand="+encodeURIComponent(selectedBrand.id):"")} className="bm-analytics-secondary">Community</Link><Link href={"/dashboard/crm"+(selectedBrand?"?brand="+encodeURIComponent(selectedBrand.id):"")} className="bm-analytics-secondary">CRM</Link><Link href={"/dashboard/content-studio"+(selectedBrand?"?brandId="+encodeURIComponent(selectedBrand.id):"")} className="bm-analytics-secondary">New post</Link><Link href={"/dashboard/analytics/youtube"+(selectedBrand?"?brand="+encodeURIComponent(selectedBrand.id):"")} className="bm-analytics-secondary">YouTube reports</Link><Link href="/dashboard/social-accounts" className="bm-analytics-secondary">Accounts</Link><AnalyticsSyncButton disabledReason={providerBackendConfigured ? undefined : "Provider syncing is not configured."}/></div>
        </header>
        {availableBrands.length>1 && (
          <nav className="mt-3 flex flex-wrap items-center gap-2" aria-label="Select analytics brand">
            {availableBrands.map(brand=>(
              <Link key={brand.id} href={"/dashboard/analytics?brand="+encodeURIComponent(brand.id)+"&period="+period}
                aria-current={brand.id===selectedBrand?.id?"page":undefined}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium ${brand.id===selectedBrand?.id?"border-blue-300 bg-blue-50 text-blue-900":"border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>{brand.name}</Link>
            ))}
          </nav>
        )}

        <nav className="flex flex-wrap items-center gap-2 my-2 text-xs" aria-label="Provider metric snapshot window"><span>Date range</span>{[7,30,90].map(days=><Link key={days} aria-current={period===days?"page":undefined} className={period===days?"rounded border border-[#0F52BA] bg-[#0F52BA] text-white px-2 py-1":"rounded border px-2 py-1"} href={"/dashboard/analytics?"+new URLSearchParams({period:String(days),...(selectedBrand?{brand:selectedBrand.id}:{})}).toString()}>{days} days</Link>)}<span>Latest snapshots (non-cumulative).</span></nav>
        {providerAnalyticsUnavailable && (
          <div className="bm-analytics-service-status" role="status">
            <strong>Provider metrics temporarily unavailable</strong>
            <span>Your connected-account publishing activity remains visible. Reach, impressions, follower snapshots and provider verification need the private analytics service.</span>
            <Link href="/dashboard/social-accounts">Review connected accounts</Link>
          </div>
        )}
        {error && <div className="bm-analytics-error" role="alert">Some workspace content could not be loaded. Your other analytics remain accessible.</div>}
        <>
          <div className="ar-home-section-heading"><h2>Performance summary</h2><small>Latest available snapshots · {period} days</small></div>
          <section className="bm-analytics-metrics" aria-label="Real social performance">
            <MetricCard label="Reach" value={measuredField("reach") ? compactNumber(performance.totals.reach) : "N/A"} detail={coverage("reach")} tone="cyan" icon="globe" />
            <MetricCard label="Impressions" value={measuredField("impressions") ? compactNumber(performance.totals.impressions) : "N/A"} detail={coverage("impressions")} tone="violet" icon="eye" />
            <MetricCard label="Engagements" value={["likes","comments","shares","saves","clicks"].some(measuredField) ? compactNumber(performanceEngagements) : "N/A"} detail={["likes","comments","shares","saves","clicks"].every(field=>fieldCount(field)===performance.postsWithMetrics)&&performance.engagementRate!==null?`${performance.engagementRate}% interactions per reach (aggregate; may exceed 100%)`:"Available interaction fields only"} tone="orange" icon="trending-up" />
            <MetricCard label="Video views" value={measuredField("video_views") ? compactNumber(performance.totals.videoViews) : "N/A"} detail={coverage("video_views")} tone="green" icon="play" />
          </section>
        <section className="ar-insights-takeaways"><div className="ar-home-section-heading"><h2>Recommended next actions</h2></div><div className="ar-home-drafts"><article><strong>{queuedTargets===0?"Plan your next post":"Review your publishing schedule"}</strong><p>{queuedTargets===0?"No queued destinations in the loaded records. Prepare your next post.":queuedTargets+" queued destinations in the loaded records."}</p><Link href="/dashboard/calendar">Open calendar</Link></article><article><strong>{topImported.length?"Learn from your strongest content":"Explore your content performance"}</strong><p>{topImported.length?"Review the highest recorded "+rankMetric+" among imported posts in this window.":"Import supported social history or sync available performance data."}</p><Link href={topImported.length?"#top-posts":"/dashboard/social-history"}>{topImported.length?"Review top posts":"Open social history"}</Link></article></div></section>
          <section id="top-posts" className="ar-home-section"><div className="ar-home-section-heading"><h2>Top imported posts</h2><small>{period} days · latest available metrics</small><div className="ar-insights-rank">{["likes","comments"].map(rank=><Link key={rank} aria-current={rankMetric===rank?"page":undefined} href={"/dashboard/analytics?"+new URLSearchParams({period:String(period),rank,...(selectedBrand?{brand:selectedBrand.id}:{})}).toString()+"#top-posts"}>{rank==="likes"?"Likes":"Comments"}</Link>)}</div></div>
          {archiveError?<p role="alert">Imported posts unavailable.</p>:topImported.length?<div className="ar-insights-posts">{topImported.map((post,i)=><article className="ar-home-card ar-insights-post" key={post.id}><small>#{i+1} · {measurable(post.metrics?.[rankMetric])?.toLocaleString()} {rankMetric}</small><div className="ar-home-draft"><div><span className="ar-insights-platform"><SocialPlatformIcon platform={post.platform} size={14}/> {post.platform}</span><p>{post.caption||"Media post"}</p></div><div className="ar-home-thumb"><PostCardMedia media={post.media_url?[post.media_url]:[]}/></div></div><small>{post.published_at?new Date(post.published_at).toLocaleDateString("en-UG",{timeZone:"Africa/Kampala"}):"Date unavailable"}</small>{post.permalink&&/^https:\/\//i.test(post.permalink)&&<a href={post.permalink} target="_blank" rel="noopener noreferrer">View post</a>}</article>)}</div>:<div className="ar-home-card">No imported posts with measured {rankMetric} in this period.</div>}</section>
          <ImportedChannelReport rows={importedChannels} period={period} unavailable={Boolean(archiveError)}/>
          <details className="ar-insights-diagnostics"><summary>Content workflow counts</summary>          <section className="bm-analytics-metrics" aria-label="Content overview">
            <MetricCard label="Posts" value={all.length} detail="For selected brand" tone="violet" icon="sparkles" />
            <MetricCard label="Drafts" value={count("draft")} detail="Unpublished drafts" tone="orange" icon="pencil" />
            <MetricCard label="Scheduled" value={count("scheduled")} detail="Waiting in the queue" tone="cyan" icon="clock" />
            <MetricCard label="Published" value={count("published")} detail={`${publishedThisMonth} published this month`} tone="green" icon="external-link" />
          </section>

</details>


          <section className="bm-analytics-panel mt-5" aria-label="Imported social performance">
            <div className="bm-panel-heading">
              <div><h2>Existing social posts</h2><p>Imported directly from connected accounts · {selectedBrand?.name ?? "No brand selected"}</p></div>
              <div className="flex flex-wrap gap-2">{!archiveError&&archivedByPlatform.length>0&&<AnalyticsExport filename="arstarcom-imported-performance.csv" rows={[["Network","Imported posts (latest 1000)","Likes","Comments","Shares","Views"],...archivedByPlatform.map(row=>[row.platform,row.posts,row.likes.available?row.likes.total:null,row.comments.available?row.comments.total:null,row.shares.available?row.shares.total:null,row.views.available?row.views.total:null]) ]}/>}<Link href="/dashboard/social-history" className="bm-analytics-secondary">See posts</Link></div>
            </div>
            {archiveError ? <p className="mt-3 text-sm text-slate-600">Imported performance could not be loaded.</p> :
            !archivedByPlatform.length ? <p className="mt-3 text-sm text-slate-600">No imported posts for this brand yet.</p> :
            <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm text-slate-700">
              <thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="py-2 pr-4">Network</th><th className="py-2 pr-4">Posts</th><th className="py-2 pr-4">Likes</th><th className="py-2 pr-4">Comments</th><th className="py-2 pr-4">Shares</th><th className="py-2">Views</th></tr></thead>
              <tbody>{archivedByPlatform.map(row=>{
                const number=(metric:{total:number;available:number})=>metric.available?metric.total.toLocaleString("en-UG"):"N/A";
                return <tr key={row.platform} className="border-b border-slate-100 last:border-0">
                  <td className="py-3 pr-4 capitalize font-medium">{row.platform.replaceAll("_"," ")}</td><td className="py-3 pr-4">{row.posts}</td>
                  <td className="py-3 pr-4">{number(row.likes)}</td><td className="py-3 pr-4">{number(row.comments)}</td>
                  <td className="py-3 pr-4">{number(row.shares)}</td><td className="py-3">{number(row.views)}</td>
                </tr>;
              })}</tbody>
            </table></div>}
            <p className="mt-3 text-xs text-slate-500">Latest 1,000 imported posts. N/A = unavailable.</p>
          </section>

          <section className="bm-analytics-panel mt-5" aria-label="Follower growth">
            <div className="bm-panel-heading">
              <div>
                
                <h2>Follower baseline</h2>
                <p>Verified public Bluesky profile counts. Growth appears after at least two different daily snapshots.</p>
              </div>
              <span className="bm-count-pill">Last 30 days</span>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {blueskyFollowerTrends.map((profile) => (
                <div key={profile.accountId} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <SocialPlatformIcon platform="bluesky" size={18} />
                    {profile.username || "Bluesky profile"}
                  </div>
                  <strong className="text-2xl text-slate-900">{profile.followers === null ? "N/A" : compactNumber(profile.followers)}</strong>
                  <p className="mt-1 text-xs text-slate-500">Current followers (last verified snapshot)</p>
                  <p className="mt-2 text-sm text-slate-700">
                    {profile.followerChange === null ? "Baseline started; growth comparison pending" :
                      `${profile.followerChange > 0 ? "+" : ""}${profile.followerChange} followers since ${profile.firstSampleDate}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {profile.lastSampleDate ? `Last checked ${profile.lastSampleDate}` : "Run Sync performance to collect the first sample"}
                  </p>
                </div>
              ))}
              {blueskyFollowerTrends.length === 0 ? (
                <p className="text-sm text-slate-500">Connect a Bluesky account to measure its follower baseline.</p>
              ) : null}
            </div>
            {analyticsHealth.accounts.some((account) => account.platform === "linkedin") ? (
              <p className="mt-3 text-xs text-slate-600">
                LinkedIn profile-view and follower analytics need additional LinkedIn approval (r_member_profileAnalytics).
                Publishing permission alone does not provide these statistics.
              </p>
            ) : null}
          </section>

          <section className="bm-analytics-panel mt-5">
            <div className="bm-panel-heading">
              <div>
                
                <h2>Top content performance</h2>
                <p>Ranked from synced provider engagement within the selected snapshot window.</p>
              </div>
              <span className="bm-count-pill">{performanceIntelligence.measuredPosts} measured</span>
            </div>
            {performanceIntelligence.topByEngagements.length?<div className="ar-insights-posts">{performanceIntelligence.topByEngagements.slice(0,5).map((item,i)=><Link key={item.targetId} href={"/dashboard/content-studio?contentId="+encodeURIComponent(item.contentId)} className="ar-home-card ar-insights-post"><small>#{i+1} · {compactNumber(item.metrics.engagements)} measured interactions</small><span className="ar-insights-platform"><SocialPlatformIcon platform={item.destinationPlatform} size={14}/> {item.destinationPlatform}</span><strong>{item.title||"Untitled content"}</strong><p>{item.caption||"No caption"}</p></Link>)}</div>:<EmptyState title="No performance ranking yet" detail="No performance data yet."/>}
          </section>

          <section className="bm-analytics-main-grid">
            <article className="bm-analytics-panel bm-activity-panel">
              <div className="bm-panel-heading"><div><h2>Publishing activity</h2><p>Last seven days</p></div><span className="bm-panel-icon violet">⌁</span></div>
              <div className="bm-activity-legend"><span><i className="legend-created" /> Content created</span><span><i className="legend-published" /> Destinations published</span></div>
              <div className="bm-bar-chart" role="img" aria-label="Bar chart showing daily posts created and published over the last seven days">
                {weeklyActivity.map((day) => <div className="bm-bar-day" key={day.label}><div className="bm-bars"><span className="bm-bar bm-bar-created" style={{ height: `${day.created / maxActivity * 100}%` }} title={`${day.created} created`} /><span className="bm-bar bm-bar-published" style={{ height: `${day.sent / maxActivity * 100}%` }} title={`${day.sent} published`} /></div><span className="bm-bar-label">{day.label}</span></div>)}
              </div>
              <div className="bm-chart-footnote"><span className="bm-live-dot" /> Live from your workspace records <span className="bm-footnote-period">LAST 7 DAYS</span></div>
            </article>

            <article className="bm-analytics-panel bm-status-panel">
              <div className="bm-panel-heading"><div><h2>Destination status</h2><p>Publishing attempts across connected accounts</p></div><span className="bm-panel-icon cyan">◉</span></div>
              <div className="bm-donut-layout">
                <div className="bm-donut" style={{ background: totalTargetStates ? `conic-gradient(${donutStops})` : "conic-gradient(#e2e8f0 0% 100%)" }} role="img" aria-label={`Destination status: ${publishedTargets} published, ${queuedTargets} queued, ${failedTargets} failed`}><div className="bm-donut-hole"><strong>{totalTargetStates}</strong><span>DESTINATIONS</span></div></div>
                <div className="bm-donut-legend">{statusParts.map((part) => <div className="bm-donut-row" key={part.label}><span className="bm-donut-label"><i style={{ background: part.color }} />{part.label}</span><strong>{part.value}</strong></div>)}</div>
              </div>
              {failedTargets > 0 ? <div className="bm-insight-note warning"><span>!</span><div><strong>{failedTargets} failed {failedTargets === 1 ? "post needs" : "posts need"} attention</strong><p>Review the publishing error before retrying.</p></div></div> : <div className="bm-insight-note positive"><span>✓</span><div><strong>No failed posts recorded</strong><p>Keep your publishing queue moving.</p></div></div>}
            </article>
          </section>

          <section className="bm-analytics-bottom-grid">
            <article className="bm-analytics-panel bm-channels-panel">
              <div className="bm-panel-heading"><div><h2>Publishing distribution</h2><p>Loaded publishing records by platform</p></div><span className="bm-count-pill">{platforms.length} channels</span></div>
              {platforms.length ? <div className="bm-channel-list">{platforms.map((platform, index) => {
                const platformAccounts = accounts.filter((account) => account.platform === platform);
                const platformTargets = targets.filter((target) => platformAccounts.some((account) => account.id === target.social_account_id));
                const publishedCount = platformTargets.filter((target) => target.status === "published").length;
                const failedCount = platformTargets.filter((target) => target.status === "failed").length;
                const total = platformTargets.length;
                const rate = total ? Math.round(publishedCount / total * 100) : 0;
                return <div className="bm-channel-row" key={platform}><span className="bm-channel-mark" style={{ "--channel-color": palette[index % palette.length] } as import("react").CSSProperties}><SocialPlatformIcon platform={platform} size={19} /></span><div className="bm-channel-info"><div className="bm-channel-title"><strong>{platform}</strong><span>{platformAccounts.length} account{platformAccounts.length === 1 ? "" : "s"}</span></div><div className="bm-channel-track"><span style={{ width: `${total ? Math.max(4, publishedCount / Math.max(1, total) * 100) : 0}%`, background: palette[index % palette.length] }} /></div></div><div className="bm-channel-stats"><strong>{publishedCount}<small> published</small></strong><span className={failedCount ? "bm-fail-count" : ""}>{failedCount} failed</span></div></div>;
              })}</div> : <EmptyState title="No connected channels yet" detail="Connect a social account to start tracking your publishing footprint." />}
            </article>

            <article className="bm-analytics-panel bm-learning-panel">
              <div className="bm-panel-heading"><div><h2>Creative learning signals</h2><p>Your feedback helps guide future local generation</p></div><span className="bm-panel-icon pink">✧</span></div>
              <div className="bm-feedback-grid"><div className="bm-feedback-card useful"><span>✦ Useful</span><strong>{positiveFeedback}</strong><small>positive signals</small></div><div className="bm-feedback-card improve"><span>↗ Needs work</span><strong>{negativeFeedback}</strong><small>improvement signals</small></div></div>
              <div className="bm-learning-foot"><span>Learning events checked</span><strong>{learningEvents.length} <small>/ 100 recent</small></strong></div>
              <p className="bm-data-note">Real post performance is supported for Facebook, Instagram, X, Bluesky, TikTok and LinkedIn. TikTok needs video.list; LinkedIn needs r_member_postAnalytics.</p>
            </article>
          </section>

          <section className="bm-analytics-panel mt-5" aria-label="Best posting times and competitor benchmarks">
            <div className="bm-panel-heading">
              <div>
                <h2>Best posting windows (180-day publishing footprint)</h2>
                <p>Derived from verified published posts on this brand — no synthetic schedules.</p>
              </div>
              <Link href={selectedBrand ? `/dashboard/growth?brand=${encodeURIComponent(selectedBrand.id)}` : "/dashboard/growth"} className="bm-analytics-secondary">Competitors &amp; public pages →</Link>
            </div>
            {topSlots.length ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {topSlots.map((slot) => (
                  <div key={`${slot.platform}-${slot.dow}-${slot.hour}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
                    <div className="flex items-center gap-2">
                      <SocialPlatformIcon platform={slot.platform} size={18} />
                      <div>
                        <strong className="block text-slate-900">{slot.label}</strong>
                        <small className="capitalize text-slate-500">{slot.platform}</small>
                      </div>
                    </div>
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">{slot.published_posts} published</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No historical posting pattern yet" detail="Publish a few posts across your connected channels to surface your brand's top posting slots." />
            )}
          </section>

          <details className="ar-insights-diagnostics"><summary>Publishing reliability &amp; account permissions</summary>          <section className="bm-analytics-panel mt-5" aria-label="Publishing reliability">
            <div className="bm-panel-heading">
              <div>
                
                <h2>Publishing reliability</h2>
                <p>Delays are flagged after 15 minutes; attempts stuck publishing after 10 minutes. No automatic reposting.</p>
              </div>
              <Link href="/dashboard/publishing/visibility" className="bm-analytics-secondary">Verify posts →</Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Overdue queued posts</p>
                <strong className={`mt-2 block text-2xl ${overdueTargets.length ? "text-amber-700" : "text-slate-900"}`}>{overdueTargets.length}</strong>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Stalled publishing attempts</p>
                <strong className={`mt-2 block text-2xl ${stalledTargets.length ? "text-red-700" : "text-slate-900"}`}>{stalledTargets.length}</strong>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Publishing worker</p>
                <strong className={`mt-2 block text-sm ${publishingWorkerFresh ? "text-emerald-700" : "text-amber-700"}`}>
                  {publishingWorkerFresh ? "Running" : "Needs checking"}
                </strong>
                <p className="mt-1 text-xs text-slate-500">
                  {publishingWorkerLastSuccess ? `Last success: ${new Date(publishingWorkerLastSuccess).toLocaleString("en-UG")}` : "No successful heartbeat yet"}
                </p>
              </div>
            </div>
            {(overdueTargets.length || stalledTargets.length) ? (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Some posts need attention.
              </p>
            ) : <p className="mt-3 text-xs text-slate-500">No overdue or stalled posts in this workspace at the time of this check.</p>}
          </section>

          <section className="bm-analytics-panel mt-5">
            <div className="bm-panel-heading">
              <div>
                
                <h2>Analytics permission health</h2>
                <p>Performance access by account</p>
              </div>
              <span className="bm-count-pill">{analyticsHealth.summary.ready} ready</span>
            </div>
            {analyticsHealth.accounts.length ? (
              <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {analyticsHealth.accounts.map((account) => {
                  const label = account.accountName || account.username || account.platform;
                  const statusLabel =
                    account.analyticsStatus === "ready" ? "Ready" :
                    account.analyticsStatus === "permission_required" ? "Permission needed" :
                    account.analyticsStatus === "unsupported" ? "Not supported yet" :
                    account.analyticsStatus === "error" ? "Provider error" : "Not checked yet";
                  const statusClass =
                    account.analyticsStatus === "ready" ? "border-emerald-200 bg-emerald-50 text-emerald-800" :
                    account.analyticsStatus === "permission_required" ? "border-amber-200 bg-amber-50 text-amber-800" :
                    account.analyticsStatus === "unsupported" ? "border-slate-200 bg-slate-50 text-slate-700" :
                    account.analyticsStatus === "error" ? "border-red-200 bg-red-50 text-red-800" :
                    "border-blue-200 bg-blue-50 text-blue-800";
                  return (
                    <article key={account.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <SocialPlatformIcon platform={account.platform} size={18} />
                            <strong className="truncate text-sm text-slate-900">{label}</strong>
                          </div>
                          <p className="mt-1 text-xs capitalize text-slate-500">{account.platform}</p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusClass}`}>{statusLabel}</span>
                      </div>
                      <p className="mt-3 line-clamp-3 text-xs leading-5 text-slate-600">
                        {account.message || (account.analyticsStatus === "ready"
                          ? "BrandMind can sync supported post-performance metrics for this account."
                          : "Run performance sync to test this connection.")}
                      </p>
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-[10px] text-slate-400">
                        <span>{account.scopes.length} declared scope{account.scopes.length === 1 ? "" : "s"}</span>
                        <span>{account.lastSuccessfulSyncAt ? `Last sync ${new Date(account.lastSuccessfulSyncAt).toLocaleDateString("en-UG")}` : "No successful sync yet"}</span>
                      </div>
                      {account.analyticsStatus === "permission_required" ? (
                        <Link href={`/dashboard/social-accounts?brandId=${encodeURIComponent(account.brandId)}`} className="mt-3 inline-flex text-xs font-bold text-blue-700 hover:underline">
                          Review connection →
                        </Link>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="No connected accounts to check" detail="Connect a social account and BrandMind will track analytics readiness here." />
            )}
          </section>

</details>
          <section className="bm-data-boundary"><div><h2>Data coverage</h2><p>Metrics depend on connected account permissions.</p></div><div className="bm-boundary-chips"><span><i className="state-available" /> Content workflow</span><span><i className="state-available" /> Social performance</span><span className="bm-workspace-chip">{activeWorkspace?.name ?? "No workspace"}</span></div></section>
        </>
      </div>
    </main>
  );
}

function MetricCard({ label, value, detail, tone, icon }: { label: string; value: number | string; detail: string; tone: string; icon: string }) {
  return <article className={`bm-metric-card tone-${tone}`}><div className="bm-metric-top"><span>{label}</span><i><AppIcon name={icon} size={16}/></i></div><strong>{value}</strong><p>{detail}</p></article>;
}
function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="bm-empty-state"><span><AppIcon name="sparkles" size={18}/></span><strong>{title}</strong><p>{detail}</p></div>;
}
