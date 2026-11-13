import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import { getLatestSocialPerformance, getSocialAnalyticsHealth, getTopContentPerformance } from "@/lib/analytics/social-performance";
import { getBlueskyFollowerTrends } from "@/lib/analytics/profile-stats";
import { evaluatePublishingQueueHealth } from "@/lib/operations/publishing-queue-health";
import { createAdminClient } from "@/lib/supabase/admin";
import AnalyticsSyncButton from "./analytics-sync-button";

type ContentItem = { id: string; status: string; platform: string | null; created_at: string; published_at: string | null };
type SocialAccount = { id: string; platform: string; account_name: string | null; username: string | null; status: string; metadata: Record<string, unknown> | null };
type ContentTarget = { id: string; status: string; content_id: string; social_account_id: string; published_at: string | null; scheduled_at: string | null; updated_at: string | null };
type LearningEvent = { event_type: string; feedback_text: string | null; metadata: unknown; created_at: string };

const platformMark = (platform: string) => ({ instagram: "◎", facebook: "f", linkedin: "in", tiktok: "♪", x: "𝕏", bluesky: "✦", pinterest: "P" }[platform] ?? "•");
const palette = ["#8b5cf6", "#06b6d4", "#f97316", "#ec4899", "#84cc16", "#f59e0b", "#3b82f6"];

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return <main className="p-8">Authentication required.</main>;

  const workspaces = await listMyWorkspacesAndBrands();
  const activeWorkspace = await getActiveWorkspace(workspaces);
  const brandIds = (activeWorkspace?.brands ?? []).map((brand) => brand.id);
  const [{ data: items, error }, { data: rawAccounts }, { data: learningRows }] = await Promise.all([
    brandIds.length ? supabase.from("content_items").select("id,status,platform,created_at,published_at").in("brand_id", brandIds) : Promise.resolve({ data: [], error: null }),
    brandIds.length ? supabase.from("social_accounts").select("id,platform,account_name,username,status,metadata").in("brand_id", brandIds) : Promise.resolve({ data: [] }),
    brandIds.length ? supabase.from("brandmind_learning_events").select("event_type,feedback_text,metadata,created_at").in("brand_id", brandIds).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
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
        getLatestSocialPerformance({ brandIds, days: 90 }),
        getSocialAnalyticsHealth({ brandIds }),
        getTopContentPerformance({ brandIds, days: 90, limit: 6 }),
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
    periodDays:90,measuredPosts:0,topByEngagements:[],topByReach:[],topByVideoViews:[],
  };
  const performance = providerResults?.[0]?.status === "fulfilled" ? providerResults[0].value : blankPerformance;
  const analyticsHealth = providerResults?.[1]?.status === "fulfilled" ? providerResults[1].value : blankHealth;
  const performanceIntelligence = providerResults?.[2]?.status === "fulfilled" ? providerResults[2].value : blankIntelligence;
  const blueskyFollowerTrends = providerResults?.[3]?.status === "fulfilled" ? providerResults[3].value : [];
  const providerAnalyticsUnavailable = !providerResults || providerResults.some(result=>result.status==="rejected");
  const contentIds = all.map((item) => item.id);
  const accountIds = accounts.map((account) => account.id);
  const { data: rawTargets } = contentIds.length && accountIds.length
    ? await supabase.from("content_targets").select("id,status,content_id,social_account_id,published_at,scheduled_at,updated_at").in("content_id", contentIds).in("social_account_id", accountIds)
    : { data: [] };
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
    ? Date.now() - Date.parse(publishingWorkerLastSuccess) < 5 * 60 * 1000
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
  const compactNumber = (value: number) => new Intl.NumberFormat("en", { notation: value >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);

  return (
    <main className="bm-analytics min-h-[calc(100vh-4.25rem)] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="bm-analytics-inner mx-auto max-w-[1480px]">
        <nav className="bm-analytics-breadcrumb" aria-label="Breadcrumb">
          <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">/</span><span aria-current="page">Analytics</span>
          <Link href="/dashboard/calendar" className="bm-analytics-breadcrumb-calendar">Calendar</Link>
        </nav>
        <header className="bm-analytics-hero">
          <div className="bm-analytics-hero-copy">
            <span className="bm-analytics-eyebrow"><span className="bm-live-dot" /> PERFORMANCE STUDIO / OVERVIEW</span>
            <h1>Make every post <span>count.</span></h1>
            <p>Your publishing operation at a glance. See what’s moving, what needs attention, and where your content is going.</p>
            <div className="bm-analytics-actions">
              <Link href="/dashboard/content-studio" className="bm-analytics-primary">＋ Create a post <span>↗</span></Link>
              <Link href="/dashboard/social-accounts" className="bm-analytics-secondary">Connected accounts →</Link>
              <AnalyticsSyncButton disabledReason={providerBackendConfigured ? undefined : "Provider syncing is not configured for this preview."} />
            </div>
          </div>
          <div className="bm-hero-orbit" aria-hidden="true">
            <div className="bm-orbit-ring bm-orbit-ring-one" /><div className="bm-orbit-ring bm-orbit-ring-two" />
            <span className="bm-orbit-node node-a">◎</span><span className="bm-orbit-node node-b">in</span><span className="bm-orbit-node node-c">♪</span>
            <div className="bm-orbit-core"><span>BM</span><small>IN MOTION</small></div>
          </div>
        </header>

        {providerAnalyticsUnavailable && (
          <div className="bm-analytics-service-status" role="status">
            <strong>Provider metrics temporarily unavailable</strong>
            <span>Your connected-account publishing activity remains visible. Reach, impressions, follower snapshots and provider verification need the private analytics service.</span>
            <Link href="/dashboard/social-accounts">Review connected accounts</Link>
          </div>
        )}
        {error && <div className="bm-analytics-error" role="alert">Some workspace content could not be loaded. Your other analytics remain accessible.</div>}
        <>
          <section className="bm-analytics-metrics" aria-label="Content overview">
            <MetricCard label="Total content" value={all.length} detail="Across this workspace" tone="violet" icon="✳" />
            <MetricCard label="Drafts in progress" value={count("draft")} detail="Ready for your next move" tone="orange" icon="✎" />
            <MetricCard label="Scheduled posts" value={count("scheduled")} detail="Waiting in the queue" tone="cyan" icon="◷" />
            <MetricCard label="Published" value={count("published")} detail={`${publishedThisMonth} published this month`} tone="green" icon="↗" />
          </section>

          <section className="bm-analytics-metrics" aria-label="Real social performance">
            <MetricCard label="Reach" value={performance.postsWithMetrics ? compactNumber(performance.totals.reach) : "—"} detail={performance.postsWithMetrics ? `${performance.postsWithMetrics} posts measured` : "No supported synced data"} tone="cyan" icon="◎" />
            <MetricCard label="Impressions" value={performance.postsWithMetrics ? compactNumber(performance.totals.impressions) : "—"} detail={performance.lastSyncedAt ? `Updated ${new Date(performance.lastSyncedAt).toLocaleDateString("en-UG")}` : "Unavailable until provider sync"} tone="violet" icon="◉" />
            <MetricCard label="Engagements" value={performance.postsWithMetrics ? compactNumber(performanceEngagements) : "—"} detail={performance.engagementRate !== null ? `${performance.engagementRate}% engagement rate` : "Awaiting supported metrics"} tone="orange" icon="↗" />
            <MetricCard label="Video views" value={performance.postsWithMetrics ? compactNumber(performance.totals.videoViews) : "—"} detail="Supported published media only" tone="green" icon="▶" />
          </section>

          <section className="bm-analytics-panel mt-5" aria-label="Publishing reliability">
            <div className="bm-panel-heading">
              <div>
                <span className="bm-analytics-eyebrow">AUTOMATIC MONITORING</span>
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
                Review the affected publishing attempts before retrying. A provider might have published a post even if BrandMind did not receive confirmation.
              </p>
            ) : <p className="mt-3 text-xs text-slate-500">No overdue or stalled posts in this workspace at the time of this check.</p>}
          </section>

          <section className="bm-analytics-panel mt-5" aria-label="Follower growth">
            <div className="bm-panel-heading">
              <div>
                <span className="bm-analytics-eyebrow">AUDIENCE GROWTH</span>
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
                  <strong className="text-2xl text-slate-900">{profile.followers === null ? "—" : compactNumber(profile.followers)}</strong>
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
                <span className="bm-analytics-eyebrow">PERFORMANCE INTELLIGENCE</span>
                <h2>What content is working</h2>
                <p>Ranked from real synced provider engagement—not guesses or placeholder scores.</p>
              </div>
              <span className="bm-count-pill">{performanceIntelligence.measuredPosts} measured</span>
            </div>
            {performanceIntelligence.topByEngagements.length ? (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="border-b border-slate-200 px-3 py-3">Content</th>
                      <th className="border-b border-slate-200 px-3 py-3">Platform</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right">Engagements</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right">Reach</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right">Views</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {performanceIntelligence.topByEngagements.map((item, index) => (
                      <tr key={item.targetId} className="group">
                        <td className="border-b border-slate-100 px-3 py-3">
                          <div className="flex items-start gap-3">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-500">#{index + 1}</span>
                            <div className="min-w-0">
                              <strong className="block max-w-[360px] truncate text-slate-900">{item.title || "Untitled content"}</strong>
                              <span className="mt-1 block max-w-[420px] truncate text-xs text-slate-500">{item.caption || "No caption"}</span>
                            </div>
                          </div>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3">
                          <span className="inline-flex items-center gap-2 capitalize text-slate-700">
                            <SocialPlatformIcon platform={item.destinationPlatform} size={16} />
                            {item.destinationPlatform}
                          </span>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right font-bold text-slate-900">{compactNumber(item.metrics.engagements)}</td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right text-slate-600">{compactNumber(item.metrics.reach)}</td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right text-slate-600">{compactNumber(item.metrics.videoViews)}</td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right text-slate-600">{item.metrics.engagementRate !== null ? `${item.metrics.engagementRate}%` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No performance ranking yet" detail="Publish content and sync provider metrics to let BrandMind identify what is working." />
            )}
          </section>

          <section className="bm-analytics-main-grid">
            <article className="bm-analytics-panel bm-activity-panel">
              <div className="bm-panel-heading"><div><span className="bm-analytics-eyebrow">YOUR RHYTHM</span><h2>Publishing activity</h2><p>Content created and destinations published over the last 7 days</p></div><span className="bm-panel-icon violet">⌁</span></div>
              <div className="bm-activity-legend"><span><i className="legend-created" /> Content created</span><span><i className="legend-published" /> Destinations published</span></div>
              <div className="bm-bar-chart" role="img" aria-label="Bar chart showing daily content created and destinations published over the last seven days">
                {weeklyActivity.map((day) => <div className="bm-bar-day" key={day.label}><div className="bm-bars"><span className="bm-bar bm-bar-created" style={{ height: `${Math.max(day.created ? 8 : 3, day.created / maxActivity * 100)}%` }} title={`${day.created} created`} /><span className="bm-bar bm-bar-published" style={{ height: `${Math.max(day.sent ? 8 : 3, day.sent / maxActivity * 100)}%` }} title={`${day.sent} published`} /></div><span className="bm-bar-label">{day.label}</span></div>)}
              </div>
              <div className="bm-chart-footnote"><span className="bm-live-dot" /> Live from your workspace records <span className="bm-footnote-period">LAST 7 DAYS</span></div>
            </article>

            <article className="bm-analytics-panel bm-status-panel">
              <div className="bm-panel-heading"><div><span className="bm-analytics-eyebrow">DELIVERY HEALTH</span><h2>Destination status</h2><p>Publishing attempts across connected accounts</p></div><span className="bm-panel-icon cyan">◉</span></div>
              <div className="bm-donut-layout">
                <div className="bm-donut" style={{ background: totalTargetStates ? `conic-gradient(${donutStops})` : "conic-gradient(#e2e8f0 0% 100%)" }} role="img" aria-label={`Destination status: ${publishedTargets} published, ${queuedTargets} queued, ${failedTargets} failed`}><div className="bm-donut-hole"><strong>{totalTargetStates}</strong><span>DESTINATIONS</span></div></div>
                <div className="bm-donut-legend">{statusParts.map((part) => <div className="bm-donut-row" key={part.label}><span className="bm-donut-label"><i style={{ background: part.color }} />{part.label}</span><strong>{part.value}</strong></div>)}</div>
              </div>
              {failedTargets > 0 ? <div className="bm-insight-note warning"><span>!</span><div><strong>{failedTargets} failed {failedTargets === 1 ? "destination needs" : "destinations need"} attention</strong><p>Review the publishing error before retrying.</p></div></div> : <div className="bm-insight-note positive"><span>✓</span><div><strong>No failed destinations recorded</strong><p>Keep your publishing queue moving.</p></div></div>}
            </article>
          </section>

          <section className="bm-analytics-bottom-grid">
            <article className="bm-analytics-panel bm-channels-panel">
              <div className="bm-panel-heading"><div><span className="bm-analytics-eyebrow">DISTRIBUTION</span><h2>Your channels</h2><p>Compare publishing volume across connected social platforms</p></div><span className="bm-count-pill">{platforms.length} channels</span></div>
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
              <div className="bm-panel-heading"><div><span className="bm-analytics-eyebrow">LOCAL AI FEEDBACK</span><h2>Creative learning signals</h2><p>Your feedback helps guide future local generation</p></div><span className="bm-panel-icon pink">✧</span></div>
              <div className="bm-feedback-grid"><div className="bm-feedback-card useful"><span>✦ Useful</span><strong>{positiveFeedback}</strong><small>positive signals</small></div><div className="bm-feedback-card improve"><span>↗ Needs work</span><strong>{negativeFeedback}</strong><small>improvement signals</small></div></div>
              <div className="bm-learning-foot"><span>Learning events checked</span><strong>{learningEvents.length} <small>/ 100 recent</small></strong></div>
              <p className="bm-data-note">Real post performance is supported for Facebook, Instagram, X, Bluesky, TikTok and LinkedIn. TikTok needs video.list; LinkedIn needs r_member_postAnalytics.</p>
            </article>
          </section>

          <section className="bm-analytics-panel mt-5">
            <div className="bm-panel-heading">
              <div>
                <span className="bm-analytics-eyebrow">CONNECTION HEALTH</span>
                <h2>Analytics permission health</h2>
                <p>See which connected accounts can return performance data and which need attention.</p>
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

          <section className="bm-data-boundary"><div><span className="bm-analytics-eyebrow">TRANSPARENT BY DESIGN</span><h2>What BrandMind knows today</h2><p>Workflow data and synced post performance are stored in your workspace. Provider coverage expands as permissions are added.</p></div><div className="bm-boundary-chips"><span><i className="state-available" /> Content workflow</span><span><i className="state-available" /> Social performance</span><span className="bm-workspace-chip">{activeWorkspace?.name ?? "No workspace"}</span></div></section>
        </>
      </div>
    </main>
  );
}

function MetricCard({ label, value, detail, tone, icon }: { label: string; value: number | string; detail: string; tone: string; icon: string }) {
  return <article className={`bm-metric-card tone-${tone}`}><div className="bm-metric-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><p>{detail}</p><div className="bm-metric-spark" aria-hidden="true"><span /><span /><span /><span /><span /><span /><span /></div></article>;
}
function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="bm-empty-state"><span>✦</span><strong>{title}</strong><p>{detail}</p></div>;
}
