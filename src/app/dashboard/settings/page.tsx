import Link from "next/link";
import { redirect } from "next/navigation";
import AppIcon from "@/components/app-icon";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";
import { getUserPreferencesForCurrentUser } from "@/lib/workspaces/preferences-service";
import AccountSecurityPanel from "./security-panel";
import {
  BUSINESS_CATEGORIES,
  PREFERRED_WORKFLOWS,
  PROFILE_CHALLENGES,
  PROFILE_CHANNELS,
  PROFILE_COUNTS,
  PROFILE_ROLES,
  PROFILE_TOOLS,
  goalRecommendations,
  profileRole,
} from "@/lib/workspaces/experience-profile";

const groups = [
  { name: "Account", items: [{ id: "profile", label: "Profile", icon: "user-round" }, { id: "preferences", label: "Preferences", icon: "sliders-horizontal" }, { id: "security", label: "Security", icon: "shield" }] },
  { name: "Organization", items: [{ id: "organization", label: "General", icon: "layout-grid" }, { id: "team", label: "Team & access", icon: "users" }, { id: "brands", label: "Brands", icon: "award" }, { id: "channels", label: "Channels", icon: "globe" }, { id: "usage", label: "Usage & extensions", icon: "trending-up" }] },
  { name: "Features", items: [{ id: "identity", label: "Brand identity", icon: "brain" }, { id: "customers", label: "Customers", icon: "message-circle" }] },
  { name: "Connectivity", items: [{ id: "developer", label: "API & MCP", icon: "terminal" }, { id: "integrations", label: "Apps & cloud", icon: "link-2" }, { id: "agents", label: "AI Agents", icon: "bot" }] },
] as const;

const pages = {
  organization: { title: "Organization", rows: [["Brands", "Manage brand profiles and their settings", "/dashboard/brands"], ["Channels", "Manage connected social profiles", "/dashboard/social-accounts"]] },
  brands: { title: "Brands", rows: [["Your brands", "Create and manage brand profiles", "/dashboard/brands"]] },
  channels: { title: "Channels", rows: [["Social accounts", "Connect and manage authorized channels", "/dashboard/social-accounts"]] },
  usage: { title: "Usage & extensions", rows: [["Current access", "View usage meters, storage capacity and optional add-ons", "/dashboard/plans"]] },
  identity: { title: "Brand identity", rows: [["Brand Intelligence", "Manage approved brand knowledge and voice guidelines", "/dashboard/intelligence"]] },
  customers: { title: "Customers", rows: [["CRM", "Manage customer leads, follow-ups and outcomes", "/dashboard/crm"], ["Inbox", "Review connected social & website conversations", "/dashboard/crm/inbox"], ["Saved replies", "Create and manage reusable personal reply drafts", "/dashboard/settings/replies"]] },
  integrations: { title: "Apps & cloud", rows: [["Integrations", "Review available apps and file imports", "/dashboard/integrations"]] },
  agents: { title: "AI Agents", rows: [["Connection setup", "Choose an authorized external assistant or orchestrator recipe", "/dashboard/agents"]] },
} as const;

type View = "profile" | "preferences" | "security" | "developer" | "team" | keyof typeof pages;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");
  const user = data.user;
  const verified = Boolean(user.email_confirmed_at);
  const allowed = groups.flatMap((group) => group.items.map((item) => item.id));
  const view: View = allowed.some((id) => id === params.view) ? (params.view as View) : "profile";
  const prefs = user.user_metadata;

  const [dbPrefs, organizations] = await Promise.all([
    getUserPreferencesForCurrentUser(),
    listMyWorkspacesAndBrands(),
  ]);
  const activeWorkspace = await getActiveWorkspace(organizations);
  const activeBrands = (activeWorkspace?.brands ?? []).filter((b) => b.status !== "archived");
  const brandIds = activeBrands.map((b) => b.id);

  const [memberships, accountsCountRes] = await Promise.all([
    view === "team" && organizations.length
      ? supabase.from("workspace_members").select("workspace_id,role").eq("user_id", user.id).in("workspace_id", organizations.map((o) => o.id))
      : Promise.resolve({ data: [], error: null }),
    brandIds.length
      ? supabase.from("social_accounts").select("id", { count: "exact", head: true }).in("brand_id", brandIds).eq("status", "connected")
      : Promise.resolve({ count: 0, error: null }),
  ]);

  const segmentValue = prefs.arstar_onboarding_segment === "business" ? "business" : prefs.arstar_onboarding_segment === "personal" ? "personal" : null;
  const roleKey = dbPrefs?.role ?? prefs.arstar_profile_role;
  const rawTools = dbPrefs?.existingTools.length ? dbPrefs.existingTools : (Array.isArray(prefs.arstar_profile_tools) ? prefs.arstar_profile_tools : []);
  const rawChannels = dbPrefs?.targetPlatforms.length ? dbPrefs.targetPlatforms : (Array.isArray(prefs.arstar_profile_channels) ? prefs.arstar_profile_channels : []);
  const rawGoals = dbPrefs?.objectives.length ? dbPrefs.objectives : prefs.arstar_profile_goals;
  const rawWorkflows = dbPrefs?.preferredWorkflows.length ? dbPrefs.preferredWorkflows : (Array.isArray(prefs.arstar_preferred_workflows) ? prefs.arstar_preferred_workflows : []);
  const rawChallenges = dbPrefs?.challenges.length ? dbPrefs.challenges : (Array.isArray(prefs.arstar_current_challenges) ? prefs.arstar_current_challenges : []);
  const rawCount = prefs.arstar_profile_count;
  const rawCategory = dbPrefs?.businessCategory ?? prefs.arstar_business_category;

  const role = PROFILE_ROLES.find((r) => r.key === profileRole(roleKey))?.label ?? "Not selected";
  const tools = PROFILE_TOOLS.filter((t) => rawTools.includes(t.key)).map((t) => t.label);
  const channels = PROFILE_CHANNELS.filter((t) => rawChannels.includes(t));
  const goals = goalRecommendations(rawGoals).map((g) => g.label);
  const count = PROFILE_COUNTS.find((c) => c === rawCount) ?? "Not selected";
  const category = BUSINESS_CATEGORIES.find((c) => c.key === rawCategory)?.label ?? "Not selected";
  const workflows = PREFERRED_WORKFLOWS.filter((w) => rawWorkflows.includes(w.key)).map((w) => w.label);
  const challenges = PROFILE_CHALLENGES.filter((c) => rawChallenges.includes(c.key)).map((c) => c.label);
  const connectedCount = accountsCountRes.error ? null : (accountsCountRes.count ?? 0);

  return (
    <main className="bm-saas-settings-page ar-settings-compact ar-settings-directory">
      <header className="ar-directory-heading">
        <div>
          <h1>Settings</h1>
          <p>Manage your account, brands, channels, and workspace connectivity.</p>
        </div>
        <Link href="/dashboard" className="inline-flex items-center gap-1.5" title="Return to Dashboard">
          <AppIcon name="arrow-left" size={14} /> Back to Home
        </Link>
      </header>
      <div className="ar-settings-directory-layout">
        <aside className="ar-settings-nav" aria-label="Settings categories">
          {groups.map((group) => (
            <nav key={group.name} aria-label={group.name}>
              <h2>{group.name}</h2>
              {group.items.map((item) => (
                <Link
                  key={item.id}
                  href={"/dashboard/settings?view=" + item.id}
                  aria-current={view === item.id ? "page" : undefined}
                  className="inline-flex items-center gap-2"
                >
                  <AppIcon name={item.icon} size={14} /> {item.label}
                </Link>
              ))}
            </nav>
          ))}
        </aside>
        <section className="ar-settings-content" aria-label="Selected settings">
          {view === "profile" ? (
            <>
              <h2>Profile</h2>
              <dl className="ar-settings-facts">
                <div><dt>Email</dt><dd>{user.email ?? "Unavailable"}</dd></div>
                <div><dt>Email verification</dt><dd>{verified ? "Verified" : "Verification required"}</dd></div>
                <div><dt>Account type</dt><dd>{segmentValue === "business" ? "Business" : segmentValue === "personal" ? "Personal" : "Not selected"}</dd></div>
                <div><dt>Active workspace</dt><dd>{activeWorkspace?.name ?? "None selected"} · {activeBrands.length} brand{activeBrands.length === 1 ? "" : "s"} · {connectedCount === null ? "Channels unavailable" : `${connectedCount} connected channel${connectedCount === 1 ? "" : "s"}`}</dd></div>
              </dl>
              <div className="ar-settings-quick">
                <Link href="/dashboard/settings?view=preferences" className="ar-settings-action inline-flex items-center gap-1.5"><AppIcon name="sliders-horizontal" size={14} /> Edit preferences</Link>
                <Link href="/dashboard/settings?view=security" className="inline-flex items-center gap-1.5"><AppIcon name="shield" size={14} /> Sign-in security</Link>
                <Link href="/dashboard/plans" className="inline-flex items-center gap-1.5"><AppIcon name="trending-up" size={14} /> Usage &amp; extensions</Link>
              </div>
            </>
          ) : view === "preferences" ? (
            <>
              <h2>Preferences</h2>
              <p>Your onboarding goals and preferred workflows tailor dashboard recommendations without locking out any eligible tools.</p>
              <div className="ar-settings-rows">
                {[
                  { title: "Account type", value: segmentValue === "personal" ? "Personal" : segmentValue === "business" ? "Business" : "Not selected", step: "account" },
                  { title: "Professional role", value: role, step: "role" },
                  { title: "Existing tools", value: tools.join(", ") || "Not selected", step: "tools" },
                  { title: "Number of channels", value: count, step: "count" },
                  { title: "Priority platforms", value: channels.join(", ") || "Not selected", step: "channels" },
                  { title: "Objectives", value: goals.join(", ") || "Not selected", step: "goals" },
                  { title: "Workflow & challenges", value: [category, ...workflows, ...challenges].filter((v) => v !== "Not selected").join(", ") || "Not selected", step: "workflow" },
                ].map((item) => (
                  <Link key={item.step} href={"/dashboard/onboarding?mode=edit&step=" + item.step}>
                    <span><strong>{item.title}</strong><small>{item.value}</small></span>
                    <span className="inline-flex items-center gap-1 text-xs"><AppIcon name="pencil" size={12} /> Edit</span>
                  </Link>
                ))}
              </div>
              <div className="ar-settings-quick">
                <Link href="/dashboard" className="inline-flex items-center gap-1.5"><AppIcon name="sparkles" size={14} /> Guidance tips: {dbPrefs?.cseOptOut ? "Paused (resume on Home)" : "Active"}</Link>
              </div>
            </>
          ) : view === "team" ? (
            <>
              <h2>Team &amp; access</h2>
              <p>Your recorded roles across the workspaces you can access.</p>
              {memberships.error ? (
                <p role="alert">Membership details are unavailable.</p>
              ) : organizations.length ? (
                <dl className="ar-settings-facts">
                  {organizations.map((o) => (
                    <div key={o.id}>
                      <dt>{o.name}</dt>
                      <dd>{memberships.data?.find((m) => m.workspace_id === o.id)?.role ?? "Role unavailable"} · {o.brands.filter((b) => b.status !== "archived").length} brand(s)</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p>No organizations yet.</p>
              )}
              <p>Member invitations and role changes are not available on this screen.</p>
              <div className="ar-settings-quick">
                <Link href="/dashboard/brands" className="ar-settings-action inline-flex items-center gap-1.5"><AppIcon name="award" size={14} /> Manage brands</Link>
                <Link href="/support" className="inline-flex items-center gap-1.5"><AppIcon name="help-circle" size={14} /> Get help</Link>
              </div>
            </>
          ) : view === "security" ? (
            <AccountSecurityPanel />
          ) : view === "developer" ? (
            <>
              <h2>Developer connections</h2>
              <p>Connect authorized external AI assistants without sharing account passwords.</p>
              <dl className="ar-settings-facts">
                <div><dt>Email verification</dt><dd>{verified ? "Verified" : "Required before developer setup"}</dd></div>
                <div><dt>MCP</dt><dd>OAuth connection setup</dd></div>
                <div><dt>Personal API keys</dt><dd>Not available in Settings</dd></div>
                <div><dt>Application clients and usage</dt><dd>Management interface pending</dd></div>
                <div><dt>Webhook management</dt><dd>Not available in Settings</dd></div>
              </dl>
              {verified ? (
                <Link className="ar-settings-action inline-flex items-center gap-1.5" href="/dashboard/agents">
                  <AppIcon name="terminal" size={14} /> Open AI Agents &amp; MCP guide
                </Link>
              ) : (
                <p role="status">Verify your email using the confirmation sent during registration, then revisit this page. This screen does not grant developer access.</p>
              )}
              <details>
                <summary>Connection permissions</summary>
                <p>External applications must be separately authorized. Existing server-side OAuth scopes, account permissions and publishing approvals still apply.</p>
              </details>
              <Link href="/support" className="inline-flex items-center gap-1.5"><AppIcon name="help-circle" size={14} /> Developer support</Link>
            </>
          ) : (
            <>
              <h2>{pages[view].title}</h2>
              <dl className="ar-settings-facts">
                <div><dt>Workspace</dt><dd>{activeWorkspace?.name ?? "None selected"}</dd></div>
                <div><dt>Brands / Connected channels</dt><dd>{activeBrands.length} brand{activeBrands.length === 1 ? "" : "s"} · {connectedCount === null ? "Unavailable" : `${connectedCount} connected`}</dd></div>
              </dl>
              <div className="ar-settings-rows">
                {pages[view].rows.map(([title, description, href]) => (
                  <Link key={href} href={href}>
                    <span><strong>{title}</strong><small>{description}</small></span>
                    <span className="inline-flex items-center gap-1"><AppIcon name="arrow-right" size={13} /> Open</span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
