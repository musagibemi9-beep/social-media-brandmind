import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export const dynamic = "force-dynamic";

const sectionLinks = [
  { title: "Connected accounts", detail: "Inspect connections, permissions and reconnect accounts.", href: "/dashboard/social-accounts", icon: "◎" },
  { title: "Publishing visibility", detail: "Check provider receipts against native posts without reposting.", href: "/dashboard/publishing/visibility", icon: "◉" },
  { title: "Publishing recovery", detail: "Review uncertain and stuck publishing attempts before manual resolution.", href: "/dashboard/publishing/recovery", icon: "↺" },
  { title: "Provider certification", detail: "Inspect media readiness and provider adapter limitations.", href: "/dashboard/publishing/certification", icon: "✓" },
  { title: "Brand manager", detail: "Manage identity, brand knowledge and content guidance.", href: "/dashboard/brands", icon: "◇" },
  { title: "Analytics", detail: "Review reporting coverage and publishing outcomes.", href: "/dashboard/analytics", icon: "◒" },
] as const;

export default async function SettingsPage() {
  const supabase = await createClient();
  const {data: claims, error: authError} = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) {
    return <main className="p-8"><h1 className="font-semibold">Authentication required</h1><Link href="/login">Sign in</Link></main>;
  }
  const workspaces = await listMyWorkspacesAndBrands();
  const workspace = await getActiveWorkspace(workspaces);
  if (!workspace) {
    return <main className="p-8"><h1 className="text-xl font-semibold">No workspace</h1><Link href="/dashboard/brands">Create your first brand</Link></main>;
  }
  const brandIds = workspace.brands.map(brand => brand.id);
  // Browser-scoped queries honor existing workspace, brand and account RLS.
  const [membersResult, accountsResult, contentResult] = await Promise.all([
    supabase.from("workspace_members").select("user_id,role")
      .eq("workspace_id", workspace.id).limit(250),
    brandIds.length ? supabase.from("social_accounts").select("id,status,platform")
      .in("brand_id",brandIds).limit(250) : Promise.resolve({data:[],error:null}),
    brandIds.length ? supabase.from("content_items").select("id")
      .in("brand_id",brandIds).order("updated_at",{ascending:false}).limit(500)
      : Promise.resolve({data:[],error:null}),
  ]);
  const members = membersResult.data ?? [];
  const accounts = accountsResult.data ?? [];
  const ids = (contentResult.data ?? []).map(item=>item.id);
  const targetResult = ids.length
    ? await supabase.from("content_targets").select("status").in("content_id",ids).limit(1000)
    : {data:[],error:null};
  const targets = targetResult.data ?? [];
  const role = members.find(member=>member.user_id===userId)?.role ?? "member";
  const ownerOrAdmin = role==="owner" || role==="admin";
  const connected = accounts.filter(account=>account.status==="connected").length;
  const needsReconnect = accounts.filter(account=>account.status!=="connected").length;
  const failed = targets.filter(target=>target.status==="failed").length;
  const uncertain = targets.filter(target=>target.status==="publishing").length;
  const incomplete = !!(membersResult.error || accountsResult.error || contentResult.error || targetResult.error);
  const metrics = [
    {label:"Brands",value:workspace.brands.length},
    {label:"Connected channels",value:connected},
    {label:"Accounts needing attention",value:needsReconnect},
    {label:"Failed destinations",value:failed},
    {label:"Publishing in progress",value:uncertain},
  ];
  return <main className="min-h-screen bg-[#0b0d15] px-4 py-7 text-white sm:px-7">
    <div className="mx-auto max-w-6xl">
      <header className="border-b border-white/10 pb-6">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-300">Workspace & operations</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">Your real workspace, permissions, connected publishing destinations and release-readiness tools. No simulated switches or subscription claims.</p>
      </header>
      <section className="mt-6 rounded-2xl border border-white/10 bg-white/[.035] p-5" aria-label="Workspace information">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs uppercase tracking-wider text-white/40">Active workspace</p>
            <h2 className="mt-1 text-xl font-semibold">{workspace.name}</h2>
            <p className="mt-1 text-sm text-white/50">Your access: <strong className="font-semibold text-white/75">{role}</strong></p>
          </div>
          <Link className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/10"
            href="/dashboard/brands">Manage brands</Link>
        </div>
        <p className="mt-3 text-xs text-white/40">Workspace switching is available in the main sidebar. Team invitation and role-editing controls are not yet released.</p>
      </section>
      {incomplete&&<p role="alert" className="mt-4 rounded-xl border border-rose-300/30 bg-rose-300/[.05] p-3 text-xs text-rose-100">
        Some data could not be loaded. Counts below may be incomplete; refresh or check your permissions.
      </p>}
      <section className="mt-6" aria-label="Operational indicators">
        <h2 className="text-base font-semibold">Operational snapshot</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {metrics.map(metric=><div key={metric.label} className="rounded-xl border border-white/10 bg-white/[.035] p-4">
            <p className="text-xs leading-5 text-white/50">{metric.label}</p>
            <strong className="mt-2 block text-2xl tabular-nums">{metric.value}</strong>
          </div>)}
        </div>
        <p className="mt-2 text-[11px] text-white/40">Account figures cover up to 250 accessible accounts. Publishing figures cover up to 1,000 destinations for the latest 500 accessible content items; they are not lifetime totals.</p>
      </section>
      <section className="mt-8" aria-label="Workspace members">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Team & permissions</h2>
          <span className="text-xs text-white/45">{members.length} visible members</span>
        </div>
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[.035] p-4">
          <div className="flex flex-wrap gap-2">{(["owner","admin","editor","member","viewer"] as const).map(kind=>{
            const count=members.filter(member=>member.role===kind).length;
            return count ? <span key={kind} className="rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-xs text-white/75">{kind}: {count}</span> : null;
          })}</div>
          <p className="mt-3 text-xs leading-5 text-white/50">
            {ownerOrAdmin ? "You have workspace administration access. Invitations and role changes are withheld until their audited permission workflow is built." :
              "Only workspace owners and administrators may manage membership. Your current access is shown above."}
          </p>
        </div>
      </section>
      <section className="mt-8" aria-label="Settings and tools">
        <h2 className="text-base font-semibold">Management & verification</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {sectionLinks.map(link=><Link key={link.href} href={link.href}
            className="group rounded-2xl border border-white/10 bg-white/[.035] p-5 transition hover:border-white/20 hover:bg-white/[.065] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
            <div className="flex items-center justify-between"><span className="text-lg text-violet-200">{link.icon}</span>
              <span className="text-white/40 group-hover:text-white/70">↗</span></div>
            <h3 className="mt-3 text-sm font-semibold">{link.title}</h3>
            <p className="mt-1 text-xs leading-5 text-white/50">{link.detail}</p>
          </Link>)}
        </div>
      </section>
      <p className="mt-7 text-xs leading-5 text-white/40">Read-only settings overview. Nothing on this page publishes, retries, reconnects, deletes content, modifies permissions or changes payment settings.</p>
    </div>
  </main>;
}
