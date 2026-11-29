import Link from "next/link";
import AppIcon from "@/components/app-icon";
import AgentSetupGuide from "@/components/agent-setup-guide";
import {createClient} from "@/lib/supabase/server";
import {focusLabels,profileGoals} from "@/lib/workspaces/experience-profile";
const workflows=[
 {id:"creative",title:"Creative assistant",tool:"Design Studio",description:"Prepare content concepts, design briefs and caption drafts.",href:"/dashboard/create",review:"Review copy and assets before scheduling."},
 {id:"campaign",title:"Campaign planner",tool:"Plan Studio",description:"Organize campaign goals, ideas and publishing tasks.",href:"/ideation-studio",review:"Approve the plan and selected destinations."},
 {id:"performance",title:"Performance analyst",tool:"Insights",description:"Review available results and propose next actions.",href:"/dashboard/analytics",review:"Check metric coverage and source dates."},
 {id:"customers",title:"Customer follow-up",tool:"CRM",description:"Review recorded leads and prepare follow-up drafts.",href:"/dashboard/crm",review:"Approve any customer communication separately."},
 {id:"connect",title:"Integration assistant",tool:"Integrations",description:"Review supported tools and connection requirements.",href:"/dashboard/integrations",review:"Authorize each connection and its permissions."},
 {id:"publishing",title:"Publishing assistant",tool:"Publish",description:"Prepare drafts and review scheduled destinations.",href:"/dashboard/calendar",review:"Confirm each publishing action; never retry an uncertain result automatically."}
] as const;
export default async function AgentHubPage(){
 const db=await createClient();const {data}=await db.auth.getUser();const meta=data.user?.user_metadata??{};
 const focus=focusLabels(meta.arstar_profile_role,meta.arstar_profile_goals);
 const goals=profileGoals(meta.arstar_profile_goals);
 const rank=(tool:string)=>{const i=focus.indexOf(tool);return i<0?focus.length:i};
 const ordered=[...workflows].sort((a,b)=>rank(a.tool)-rank(b.tool));
 const relevant=ordered.slice(0,3);
 return <main className="bm-saas-agents-page bm-agent-hub-v4 ar-workspace-directory"><header className="ar-directory-heading"><div><h1>AI Agents</h1><p>Choose a workflow or connect your AI assistant.</p></div><Link href="/dashboard/settings?view=developer" className="inline-flex items-center gap-1.5"><AppIcon name="settings" size={14}/> Connection settings</Link></header>
 <section className="ar-directory-group"><div className="flex items-center justify-between gap-2"><h2>Suggested workflows</h2><Link className="text-xs" href="/dashboard/onboarding?step=goals">Edit objectives</Link></div><p className="text-xs mb-2">{goals.length?"Based on your selected objectives.":"Based on your preferences."} Guided workflows, not autonomous agents.</p><div className="ar-create-gallery">{relevant.map(w=><article className="ar-create-card" key={w.id}><h3>{w.title}</h3><p>{w.description}</p><details className="ar-agent-instructions"><summary className="cursor-pointer text-xs">Review requirements</summary><p className="mt-1 text-xs">{w.review}</p></details><div className="ar-create-card-actions"><Link href={w.href}>Open {w.tool}</Link></div></article>)}</div><details className="mt-2"><summary className="cursor-pointer text-xs">Other workflows</summary><div className="ar-directory-grid mt-2">{ordered.slice(3).map(w=><Link className="ar-tool-tile" key={w.id} href={w.href}><strong>{w.title}</strong></Link>)}</div></details></section>
 <section className="ar-directory-group"><h2>Connect your AI assistant</h2><p className="text-xs mb-3">Remote MCP server access uses OAuth with workspace permissions. Legacy developer-token authentication is blocked outside local development, and third-party AI app directories are not certified for automatic publishing without explicit confirmation.</p><AgentSetupGuide/></section>
 <Link className="text-xs" href="/support">Contact support</Link></main>;
}
