import {redirect} from "next/navigation";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import WorkflowLauncher from "./workflow-launcher";
import PlanUsageMeter from "@/components/billing/plan-usage-meter";
import PostCardMedia from "@/components/post-card-media";
import {POST_TEMPLATES} from "@/lib/content/create-hub";
import SocialPlatformIcon from "@/components/social-platform-icon";
import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
import {prioritizeTools,focusLabels,goalRecommendations} from "@/lib/workspaces/experience-profile";

const countValue=(r:{count:number|null;error:unknown})=>r.error||r.count===null?null:r.count;
const dateLabel=(value:string|null)=>{if(!value)return "—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":new Intl.DateTimeFormat("en-UG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Kampala"}).format(date)+" EAT"};
const platformNames:Record<string,string>={facebook:"Facebook",instagram:"Instagram",linkedin:"LinkedIn",x:"X",bluesky:"Bluesky",threads:"Threads",tiktok:"TikTok",youtube:"YouTube",pinterest:"Pinterest"};

export default async function DashboardPage(){
 const supabase=await createClient();
 const {data:session}=await supabase.auth.getUser();
 if(!session.user)redirect("/login");
 const workspaces=await listMyWorkspacesAndBrands();
 const activeWorkspace=await getActiveWorkspace(workspaces);
 const brands=(activeWorkspace?.brands??[]).filter(brand=>brand.status!=="archived");
 const anyBrand=workspaces.some(w=>w.brands.some(b=>b.status!=="archived"));
 const segment=session.user.user_metadata.arstar_onboarding_segment;
 if(!anyBrand&&segment!=="personal"&&segment!=="business")redirect("/dashboard/onboarding");
 const ids=brands.map(b=>b.id), now=new Date(), iso=now.toISOString(), since=new Date(now.getTime()-7*86400000).toISOString(),cutoff=new Date(now.getTime()-10*60000).toISOString();
 const zero={count:0,error:null};
 const empty={data:[],error:null};
 const [accountsResult,draftsResult,upcomingResult,draftTotal,queuedTotal,weeklyTotal,uncertainResult,failedResult,overdueResult]=ids.length?await Promise.all([
  supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,metadata").in("brand_id",ids),
  supabase.from("content_items").select("id,brand_id,title,caption,media_urls,status,updated_at").in("brand_id",ids).eq("status","draft").order("updated_at",{ascending:false}).limit(2),
  supabase.from("content_targets").select("id,content_id,social_account_id,scheduled_at,content_items!inner(brand_id,title)").in("content_items.brand_id",ids).eq("status","queued").gte("scheduled_at",iso).order("scheduled_at",{ascending:true}).limit(3),
  supabase.from("content_items").select("id",{count:"exact",head:true}).in("brand_id",ids).eq("status","draft"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","queued").gte("scheduled_at",iso),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","published").gte("published_at",since).lte("published_at",iso),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).or("status.eq.needs_review,and(status.eq.publishing,updated_at.lte."+cutoff+")"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","failed"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","queued").lt("scheduled_at",iso)
 ]):[empty,empty,empty,zero,zero,zero,zero,zero,zero] as const;
 const accounts=accountsResult.data??[],connected=accounts.filter(a=>a.status==="connected"&&a.metadata?.brandmindArchived!==true);
 const monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString();
 const monthEnd=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString();
 const [planRecord,publicationRecord]=activeWorkspace&&brands.length?await Promise.all([
  supabase.from("brandmind_workspace_subscriptions").select("plan_key").eq("workspace_id",activeWorkspace.id).maybeSingle(),
  supabase.from("arstar_publication_usage").select("target_id",{count:"exact",head:true}).eq("workspace_id",activeWorkspace.id).gte("published_at",monthStart).lt("published_at",monthEnd)
 ]):[{data:null,error:null},{count:null,error:null}] as const;
 const planName=planRecord.error?"Access unavailable":!planRecord.data||planRecord.data.plan_key==="free"?"Free access":planRecord.data.plan_key==="creator"?"Existing Creator access":planRecord.data.plan_key==="studio"?"Existing Studio access":"Existing access";
 const accountMap=new Map(accounts.map(a=>[a.id,a])),brandMap=new Map(brands.map(b=>[b.id,b.name]));
 const drafts=countValue(draftTotal),queued=countValue(queuedTotal),weekly=countValue(weeklyTotal),uncertain=countValue(uncertainResult),failed=countValue(failedResult),overdue=countValue(overdueResult);
 const recoveryUnknown=[uncertain,failed,overdue].some(v=>v===null);
 const needsRecovery=recoveryUnknown||(uncertain??0)+(failed??0)+(overdue??0)>0;
 const role=session.user.user_metadata.arstar_profile_role;
 const goals=session.user.user_metadata.arstar_profile_goals;
 const focus=focusLabels(role,goals);
 const recommendations=goalRecommendations(goals);
 const tools=prioritizeTools([
  {label:"Design Studio",href:"/dashboard/design-studio",description:"Create editable graphics"},
  {label:"Plan Studio",href:"/ideation-studio",description:"Organize ideas and campaigns"},
  {label:"Brand Intelligence",href:"/dashboard/intelligence",description:"Develop your brand knowledge"},
  {label:"Library",href:"/dashboard/content",description:"Find your content and drafts"},
  {label:"CRM",href:"/dashboard/crm",description:"Manage customer opportunities"},
  {label:"AI Agents",href:"/dashboard/agents",description:"Explore authorized assistants"},
  {label:"Brands",href:"/dashboard/brands",description:"Manage brand profiles"},
  {label:"Usage & extensions",href:"/dashboard/plans",description:"Review capacity and optional value"},
  {label:"Create",href:"/dashboard/create",description:"Develop content ideas"},
  {label:"Publish",href:"/dashboard/calendar",description:"Manage publishing schedules"},
  {label:"Inbox",href:"/dashboard/crm/inbox",description:"Review connected conversations"},
  {label:"Community",href:"/dashboard/community",description:"Review engagement and prepare replies"},
  {label:"Insights",href:"/dashboard/analytics",description:"Review available performance data"},
  {label:"Integrations",href:"/dashboard/integrations",description:"Connect available tools"},
  {label:"Developer settings",href:"/dashboard/settings?view=developer",description:"Review developer connection options"},
 ],role).sort((a,b)=>(focus.includes(a.label)?focus.indexOf(a.label):focus.length)-(focus.includes(b.label)?focus.indexOf(b.label):focus.length)).slice(0,4);
 const day=new Intl.DateTimeFormat("en-UG",{dateStyle:"full",timeZone:"Africa/Kampala"}).format(now);
 const hour=Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Africa/Kampala"}).format(now));
 const greeting=hour<12?"Good morning":hour<18?"Good afternoon":"Good evening";
 const steps=[
  {title:"Create a brand",description:"Organize your content and identity.",done:brands.length>0,href:"/dashboard/brands?setup=1",action:"Create brand"},
  {title:"Connect a channel",description:"Link a social profile when ready.",done:accountsResult.error?null:connected.length>0,href:"/dashboard/social-accounts",action:"Connect channel"},
  {title:"Create a post",description:"Write a draft or design your first graphic.",done:weekly!==null&&weekly>0||drafts!==null&&drafts>0||queued!==null&&queued>0?true:null,href:"/dashboard/content-studio",action:"Create post"}
 ];
 return <div className="ar-flow-page">
 <header className="ar-flow-heading"><div><p className="ar-flow-date">{day}</p><h1>{brands.length?greeting:"Welcome to ARSTARCOM"}</h1><p>{brands.length?"Plan your next post and keep your channels moving.":"Set up your first brand to start creating."}</p></div><Link className="ar-flow-primary" href={brands.length?"/dashboard/content-studio":"/dashboard/brands?setup=1"}><AppIcon name="plus" size={18}/>{brands.length?"Create post":"Create brand"}</Link></header>
 {(!brands.length||(!accountsResult.error&&!connected.length))&&<section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Get started</h2></div><div className="ar-flow-list">{steps.map(s=><Link key={s.title} href={s.href} className="ar-flow-task"><AppIcon name={s.done===true?"calendar-check":"plus"} size={19}/><div><strong>{s.title}</strong><small>{s.description}</small></div><span>{s.done===true?"Done":s.action}</span></Link>)}</div></section>}
 <WorkflowLauncher key={activeWorkspace?.id??"no-brand"} brands={brands.map(b=>({id:b.id,name:b.name}))}/>
 {brands.length>0&&<>
 {needsRecovery&&<div className="ar-flow-notice" role="status"><AppIcon name="shield" size={18}/><div><strong>Publishing needs attention</strong><small>{recoveryUnknown?"Some publishing statuses could not be loaded.":(uncertain??0)+" to review · "+(failed??0)+" failed · "+(overdue??0)+" overdue"}</small></div><Link href="/dashboard/publishing/recovery">Review</Link></div>}
 <div className="ar-flow-columns">
 <section className="ar-flow-panel"><div className="ar-flow-section-head"><div><h2>Up next</h2><small>{queued===null?"Schedule unavailable":queued+" scheduled destinations"}</small></div><Link href="/dashboard/calendar">Calendar</Link></div>
 <div className="ar-flow-list">{upcomingResult.error?<p role="alert" className="ar-flow-empty">Upcoming posts could not be loaded.</p>:upcomingResult.data?.length?upcomingResult.data.map(t=>{const a=accountMap.get(t.social_account_id),item=Array.isArray(t.content_items)?t.content_items[0]:t.content_items;return <Link href={"/dashboard/content-studio?contentId="+encodeURIComponent(t.content_id)} key={t.id} className="ar-flow-task"><SocialPlatformIcon platform={a?.platform??""} size={22}/><div><strong>{item?.title||"Untitled post"}</strong><small>{dateLabel(t.scheduled_at)} · {platformNames[a?.platform??""]||a?.platform||"Channel"}</small></div><span>Edit</span></Link>}):<div className="ar-flow-empty"><AppIcon name="calendar-check" size={28}/><strong>Your queue is clear</strong><p>Schedule a post to get your content moving.</p></div>}
 <Link className="ar-flow-add" href="/dashboard/content-studio"><AppIcon name="plus" size={18}/> Add a post</Link></div></section>
 <section className="ar-flow-panel"><div className="ar-flow-section-head"><div><h2>Continue creating</h2><small>{drafts===null?"Draft count unavailable":drafts+" drafts saved"}</small></div><Link href="/dashboard/content?status=draft">All drafts</Link></div>
 <div className="ar-flow-list">{draftsResult.error?<p role="alert" className="ar-flow-empty">Drafts unavailable.</p>:draftsResult.data?.length?draftsResult.data.map(item=><Link key={item.id} href={"/dashboard/content-studio?contentId="+encodeURIComponent(item.id)} className="ar-flow-draft"><div className="ar-flow-thumb"><PostCardMedia media={item.media_urls}/></div><div><strong>{item.title||"Untitled draft"}</strong><small>{brandMap.get(item.brand_id)??"Brand"} · {dateLabel(item.updated_at)}</small><p>{item.caption||"No caption"}</p></div></Link>):<div className="ar-flow-empty"><AppIcon name="pencil" size={28}/><strong>No drafts yet</strong><p>Start with an idea or a template.</p><Link href="/dashboard/create">Browse ideas</Link></div>}</div>
 </section></div>
 <section className="ar-flow-panel"><div className="ar-flow-section-head"><div><h2>Performance at a glance</h2><small>Past 7 days · current channel and draft counts</small></div><Link href="/dashboard/analytics">All insights</Link></div><div className="ar-flow-stats">{[{label:"Published",value:weekly,href:"/dashboard/social-history"},{label:"Channels",value:accountsResult.error?null:connected.length,href:"/dashboard/social-accounts"},{label:"Drafts",value:drafts,href:"/dashboard/content?status=draft"},{label:"Scheduled",value:queued,href:"/dashboard/calendar"}].map(m=><Link key={m.label} href={m.href}><small>{m.label}</small><strong>{m.value??"—"}</strong>{m.value===null&&<small>Unavailable</small>}</Link>)}</div></section>
 </>}
 <section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Quick access</h2><Link href="/dashboard/tools">All tools</Link></div><div className="ar-flow-shortcuts">{tools.map(t=><Link key={t.href} href={t.href}><AppIcon name="layout-grid" size={19}/><strong>{t.label}</strong><small>{t.description}</small></Link>)}</div></section>
 <details className="ar-flow-secondary"><summary>Templates, objectives &amp; account usage</summary><section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Templates</h2><Link href="/dashboard/create?tab=templates">Browse all</Link></div><div className="ar-flow-shortcuts">{POST_TEMPLATES.slice(0,4).map(t=><Link key={t.id} href={"/dashboard/content-studio?templateId="+encodeURIComponent(t.id)}><AppIcon name="book-open" size={19}/><strong>{t.name}</strong><small>{t.category}</small></Link>)}</div></section>
 {recommendations.length>0&&<section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Your objectives</h2><Link href="/dashboard/onboarding?mode=edit&step=goals">Edit</Link></div><div className="ar-flow-shortcuts">{recommendations.map(g=><Link key={g.key} href={g.href}><strong>{g.label}</strong><small>{g.action}</small></Link>)}</div></section>}
 <PlanUsageMeter state={{planName,usage:{publications:publicationRecord.error?null:publicationRecord.count,ai_actions:null}}} metrics={["publications","ai_actions"]} compact/>
 </details></div>;
}
