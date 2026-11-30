import Link from "next/link";
import {redirect} from "next/navigation";
import AppIcon from "@/components/app-icon";
import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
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
const groups=[
 {name:"Account",items:[{id:"profile",label:"Profile",icon:"user-round"},{id:"preferences",label:"Preferences",icon:"sliders-horizontal"},{id:"security",label:"Security",icon:"shield"}]},
 {name:"Organization",items:[{id:"organization",label:"General",icon:"layout-grid"},{id:"team",label:"Team & access",icon:"users"},{id:"brands",label:"Brands",icon:"award"},{id:"channels",label:"Channels",icon:"globe"},{id:"usage",label:"Usage & extensions",icon:"trending-up"}]},
 {name:"Features",items:[{id:"identity",label:"Brand identity",icon:"brain"},{id:"customers",label:"Customers",icon:"message-circle"}]},
 {name:"Connectivity",items:[{id:"developer",label:"API & MCP",icon:"terminal"},{id:"integrations",label:"Apps & cloud",icon:"link-2"},{id:"agents",label:"AI Agents",icon:"bot"}]}
] as const;
const pages={
 preferences:{title:"Preferences",rows:[["Account type","Personal or business","/dashboard/onboarding?mode=account"],["Work preferences","Role, current tools and priority channels","/dashboard/onboarding?step=preferences"]]},
 organization:{title:"Organization",rows:[["Brands","Manage brand profiles and their settings","/dashboard/brands"],["Channels","Manage connected social profiles","/dashboard/social-accounts"]]},
 brands:{title:"Brands",rows:[["Your brands","Create and manage brand profiles","/dashboard/brands"]]},
 channels:{title:"Channels",rows:[["Social accounts","Connect and manage authorized channels","/dashboard/social-accounts"]]},
 usage:{title:"Usage & extensions",rows:[["Current access","View usage and optional extensions","/dashboard/plans"]]},
 identity:{title:"Brand identity",rows:[["Brand Intelligence","Manage approved brand knowledge","/dashboard/intelligence"]]},
 customers:{title:"Customers",rows:[["CRM","Manage customer opportunities","/dashboard/crm"],["Inbox","Review connected conversations","/dashboard/crm/inbox"],["Saved replies","Create and manage reusable personal reply drafts","/dashboard/settings/replies"]]},
 integrations:{title:"Apps & cloud",rows:[["Integrations","Review available apps and file imports","/dashboard/integrations"]]},
 agents:{title:"AI Agents",rows:[["Connection setup","Choose an authorized external assistant","/dashboard/agents"]]}
} as const;
type View="profile"|"security"|"developer"|"team"|keyof typeof pages;
export default async function SettingsPage({searchParams}:{searchParams:Promise<{view?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();const {data,error}=await supabase.auth.getUser();
 if(error||!data.user)redirect("/login");
 const user=data.user,verified=Boolean(user.email_confirmed_at);
 const allowed=groups.flatMap(group=>group.items.map(item=>item.id));
 const view:View=allowed.some(id=>id===params.view)?params.view as View:"profile";
 const prefs=user.user_metadata;
 const organizations=view==="team"?await listMyWorkspacesAndBrands():[];
 const memberships=view==="team"&&organizations.length?await supabase.from("workspace_members").select("workspace_id,role").eq("user_id",user.id).in("workspace_id",organizations.map(o=>o.id)):{data:[],error:null};
 const role=PROFILE_ROLES.find(r=>r.key===profileRole(prefs.arstar_profile_role))?.label??"Not selected";
 const tools=PROFILE_TOOLS.filter(t=>Array.isArray(prefs.arstar_profile_tools)&&prefs.arstar_profile_tools.includes(t.key)).map(t=>t.label);
 const channels=PROFILE_CHANNELS.filter(t=>Array.isArray(prefs.arstar_profile_channels)&&prefs.arstar_profile_channels.includes(t));
 const goals=goalRecommendations(prefs.arstar_profile_goals).map(g=>g.label);
 const count=PROFILE_COUNTS.find(c=>c===prefs.arstar_profile_count)??"Not selected";
 const category=BUSINESS_CATEGORIES.find(c=>c.key===prefs.arstar_business_category)?.label??"Not selected";
 const workflows=PREFERRED_WORKFLOWS.filter(w=>Array.isArray(prefs.arstar_preferred_workflows)&&prefs.arstar_preferred_workflows.includes(w.key)).map(w=>w.label);
 const challenges=PROFILE_CHALLENGES.filter(c=>Array.isArray(prefs.arstar_current_challenges)&&prefs.arstar_current_challenges.includes(c.key)).map(c=>c.label);
 return <main className="bm-saas-settings-page ar-settings-compact ar-settings-directory"><header className="ar-directory-heading"><div><h1>Settings</h1><p>Manage your account, brands and connections.</p></div><Link href="/dashboard" className="inline-flex items-center gap-1.5" title="Return to Dashboard"><AppIcon name="arrow-left" size={14}/> Back to Home</Link></header>
 <div className="ar-settings-directory-layout">
 <aside className="ar-settings-nav" aria-label="Settings categories">{groups.map(group=><nav key={group.name} aria-label={group.name}><h2>{group.name}</h2>{group.items.map(item=><Link key={item.id} href={"/dashboard/settings?view="+item.id} aria-current={view===item.id?"page":undefined} className="inline-flex items-center gap-2"><AppIcon name={item.icon} size={14}/> {item.label}</Link>)}</nav>)}</aside>
 <section className="ar-settings-content" aria-label="Selected settings">
 {view==="profile"?<><h2>Profile</h2><dl className="ar-settings-facts"><div><dt>Email</dt><dd>{user.email??"Unavailable"}</dd></div><div><dt>Email verification</dt><dd>{verified?"Verified":"Verification required"}</dd></div><div><dt>Account type</dt><dd>{prefs.arstar_onboarding_segment==="business"?"Business":prefs.arstar_onboarding_segment==="personal"?"Personal":"Not selected"}</dd></div></dl><div className="ar-settings-quick"><Link href="/dashboard/settings?view=preferences" className="inline-flex items-center gap-1.5"><AppIcon name="sliders-horizontal" size={14}/> Edit preferences</Link><Link href="/dashboard/settings?view=security" className="inline-flex items-center gap-1.5"><AppIcon name="shield" size={14}/> Sign-in security</Link><Link href="/dashboard/plans" className="inline-flex items-center gap-1.5"><AppIcon name="trending-up" size={14}/> Usage &amp; extensions</Link></div></>:view==="preferences"?<><h2>Preferences</h2><p>Choose what you want to focus on. Other eligible tools remain available.</p><div className="ar-settings-rows">{[{title:"Account type",value:prefs.arstar_onboarding_segment==="personal"?"Personal":prefs.arstar_onboarding_segment==="business"?"Business":"Not selected",step:"account"},{title:"Professional role",value:role,step:"role"},{title:"Existing tools",value:tools.join(", ")||"Not selected",step:"tools"},{title:"Number of channels",value:count,step:"count"},{title:"Priority platforms",value:channels.join(", ")||"Not selected",step:"channels"},{title:"Objectives",value:goals.join(", ")||"Not selected",step:"goals"},{title:"Workflow & challenges",value:[category, ...workflows, ...challenges].filter(v=>v!=="Not selected").join(", ")||"Not selected",step:"workflow"}].map(item=><Link key={item.step} href={"/dashboard/onboarding?mode=edit&step="+item.step}><span><strong>{item.title}</strong><small>{item.value}</small></span><span className="inline-flex items-center gap-1 text-xs"><AppIcon name="pencil" size={12}/> Edit</span></Link>)}</div></>:view==="team"?<><h2>Team &amp; access</h2><p>Your recorded roles in the organizations you can access.</p>{memberships.error?<p role="alert">Membership details are unavailable.</p>:organizations.length?<dl className="ar-settings-facts">{organizations.map(o=><div key={o.id}><dt>{o.name}</dt><dd>{memberships.data?.find(m=>m.workspace_id===o.id)?.role??"Role unavailable"}</dd></div>)}</dl>:<p>No organizations yet.</p>}<p>Member invitations and role changes are not available on this screen.</p><div className="ar-settings-quick"><Link href="/dashboard/brands" className="inline-flex items-center gap-1.5"><AppIcon name="award" size={14}/> Manage brands</Link><Link href="/support" className="inline-flex items-center gap-1.5"><AppIcon name="help-circle" size={14}/> Get help</Link></div></>:view==="security"?<AccountSecurityPanel/>:view==="developer"?<><h2>Developer connections</h2><p>Connect authorized tools without sharing account passwords.</p><dl className="ar-settings-facts"><div><dt>Email verification</dt><dd>{verified?"Verified":"Required before developer setup"}</dd></div><div><dt>MCP</dt><dd>OAuth connection setup</dd></div><div><dt>Personal API keys</dt><dd>Not available in Settings</dd></div><div><dt>Application clients and usage</dt><dd>Management interface pending</dd></div><div><dt>Webhook management</dt><dd>Not available in Settings</dd></div></dl>{verified?<Link className="ar-settings-action inline-flex items-center gap-1.5" href="/dashboard/agents"><AppIcon name="terminal" size={14}/> MCP connection guide</Link>:<p role="status">Verify your email using the confirmation sent during registration, then revisit this page. This screen does not grant developer access.</p>}<details><summary>Connection permissions</summary><p>External applications must be separately authorized. Existing server-side OAuth scopes, account permissions and publishing approvals still apply.</p></details><Link href="/support" className="inline-flex items-center gap-1.5"><AppIcon name="help-circle" size={14}/> Developer support</Link></>:<><h2>{pages[view].title}</h2><div className="ar-settings-rows">{pages[view].rows.map(([title,description,href])=><Link key={href} href={href}><span><strong>{title}</strong><small>{description}</small></span><span className="inline-flex items-center gap-1"><AppIcon name="arrow-right" size={13}/> Open</span></Link>)}</div></>}
 </section></div></main>;
}
