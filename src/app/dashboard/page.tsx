import {redirect} from "next/navigation";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import WorkflowLauncher from "./workflow-launcher";
import CustomerSuccessWidget from "@/components/success/customer-success-widget";
import PlanUsageMeter from "@/components/billing/plan-usage-meter";
import { generateCustomerSuccessRecommendations } from "@/lib/success/customer-success-engine";
import PostCardMedia from "@/components/post-card-media";
import {POST_TEMPLATES} from "@/lib/content/create-hub";
import SocialPlatformIcon from "@/components/social-platform-icon";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {listMyWorkspacesAndBrands,getActiveWorkspace} from "@/lib/workspaces/workspace-service";
import {getWorkspaceUsageSummary} from "@/lib/billing/workspace-usage";
import {prioritizeTools,focusLabels,goalRecommendations,firstRunStep} from "@/lib/workspaces/experience-profile";

const countValue=(r:{count:number|null;error:unknown})=>r.error||r.count===null?null:r.count;
const dateLabel=(value:string|null)=>{if(!value)return "—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":new Intl.DateTimeFormat("en-UG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Kampala"}).format(date)+" EAT"};
const platformNames:Record<string,string>={facebook:"Facebook",instagram:"Instagram",linkedin:"LinkedIn",x:"X",bluesky:"Bluesky",threads:"Threads",tiktok:"TikTok",youtube:"YouTube",pinterest:"Pinterest"};

async function countOpenOperationalEvents(brandIds:string[]){
 if(!brandIds.length)return {count:0,error:null};
 try{
  const admin=createAdminClient();
  const res=await admin.from("operational_events").select("id",{count:"exact",head:true}).in("brand_id",brandIds).eq("status","open");
  return {count:res.error?null:res.count,error:res.error?res.error.message:null};
 }catch{
  return {count:null,error:"Operational monitoring unavailable"};
 }
}

export default async function DashboardPage(){
 const supabase=await createClient();
 const {data:session}=await supabase.auth.getUser();
 if(!session.user)redirect("/login");
 const workspaces=await listMyWorkspacesAndBrands();
 const activeWorkspace=await getActiveWorkspace(workspaces);
 const brands=(activeWorkspace?.brands??[]).filter(brand=>brand.status!=="archived");
 const anyBrand=workspaces.some(w=>w.brands.some(b=>b.status!=="archived"));
 const onboardingStep=firstRunStep(session.user.user_metadata,anyBrand);
 if(onboardingStep)redirect("/dashboard/onboarding?step="+onboardingStep);
 const ids=brands.map(b=>b.id), now=new Date(), iso=now.toISOString(), since=new Date(now.getTime()-7*86400000).toISOString(),cutoff=new Date(now.getTime()-10*60000).toISOString(),tokenSoonCutoff=now.getTime()+7*86400000;
 const todayKampala=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Kampala"}).format(now);
 const zero={count:0,error:null};
 const empty={data:[],error:null};
 const [accountsResult,draftsResult,upcomingResult,draftTotal,queuedTotal,weeklyTotal,uncertainResult,failedResult,overdueResult,followupsDueResult,knowledgePendingResult,openOpsResult,dismissedSuccessResult,openLeadsNoOutcomeResult,userPrefsResult]=ids.length?await Promise.all([
  supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,token_expires_at,refresh_token_encrypted,refresh_token_expires_at,metadata").in("brand_id",ids),
  supabase.from("content_items").select("id,brand_id,title,caption,media_urls,status,updated_at").in("brand_id",ids).eq("status","draft").order("updated_at",{ascending:false}).limit(2),
  supabase.from("content_targets").select("id,content_id,social_account_id,scheduled_at,content_items!inner(brand_id,title)").in("content_items.brand_id",ids).eq("status","queued").gte("scheduled_at",iso).order("scheduled_at",{ascending:true}).limit(3),
  supabase.from("content_items").select("id",{count:"exact",head:true}).in("brand_id",ids).eq("status","draft"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","queued").gte("scheduled_at",iso),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","published").gte("published_at",since).lte("published_at",iso),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).or("status.eq.needs_review,and(status.eq.publishing,updated_at.lte."+cutoff+")"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","failed"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","queued").lt("scheduled_at",iso),
  supabase.from("brandmind_crm_followups").select("id",{count:"exact",head:true}).in("brand_id",ids).eq("status","open").lte("due_on",todayKampala),
  supabase.from("brand_knowledge").select("id",{count:"exact",head:true}).in("brand_id",ids).eq("approved",false),
  countOpenOperationalEvents(ids),
  activeWorkspace?supabase.from("arstar_customer_success_events").select("target_key").eq("workspace_id",activeWorkspace.id).eq("event_type","recommendation_dismissed"):Promise.resolve({data:[],error:null}),
  supabase.from("brandmind_crm_leads").select("id",{count:"exact",head:true}).in("brand_id",ids).is("outcome_type",null).not("stage","in","(won,lost)"),
  supabase.from("arstar_user_preferences").select("cse_opt_out,dismissed_rec_keys,role,objectives,challenges,preferred_workflows,experience_level,automation_preference,onboarding_skipped_steps").eq("user_id",session.user.id).maybeSingle(),
 ]):[empty,empty,empty,zero,zero,zero,zero,zero,zero,zero,zero,zero,empty,zero,{data:null,error:null}] as const;
 const accounts=accountsResult.data??[],activeAccounts=accounts.filter(a=>a.metadata?.brandmindArchived!==true),connected=activeAccounts.filter(a=>a.status==="connected");
 const accountsAttention=accountsResult.error?null:activeAccounts.filter(a=>{
  if(a.status!=="connected")return true;
  const meta=a.metadata&&typeof a.metadata==="object"&&!Array.isArray(a.metadata)?(a.metadata as Record<string,unknown>):null;
  if(meta?.analyticsStatus==="permission_required"||meta?.analyticsStatus==="error")return true;
  if(a.token_expires_at){const exp=new Date(a.token_expires_at).getTime();if(!Number.isNaN(exp)&&exp<=tokenSoonCutoff)return true;}
  return false;
 }).length;
 const usageSummary=activeWorkspace&&brands.length?await getWorkspaceUsageSummary(activeWorkspace.id):null;
 const planName=usageSummary?usageSummary.planLabel:"Free / Manage";
 const accountMap=new Map(accounts.map(a=>[a.id,a])),brandMap=new Map(brands.map(b=>[b.id,b.name]));
 const drafts=countValue(draftTotal),queued=countValue(queuedTotal),weekly=countValue(weeklyTotal),uncertain=countValue(uncertainResult),failed=countValue(failedResult),overdue=countValue(overdueResult);
 const followupsDue=countValue(followupsDueResult),knowledgePending=countValue(knowledgePendingResult),openOps=countValue(openOpsResult);
 const recoveryUnknown=[uncertain,failed,overdue,openOps].some(v=>v===null);
 const publishingIssueCount=(uncertain??0)+(failed??0)+(overdue??0);
 const needsRecovery=recoveryUnknown||publishingIssueCount>0||(openOps??0)>0;

 const exceptions:Array<{id:string;icon:string;title:string;detail:string;href:string;action:string}>=[];
 if(needsRecovery){
  exceptions.push({
   id:"publishing-recovery",
   icon:"shield",
   title:"Publishing & operations exceptions",
   detail:recoveryUnknown
    ?`Operational status unavailable${openOps===null?" (monitoring service unavailable)":""} — refresh or inspect recovery log.`
    :`${uncertain??0} to review · ${failed??0} failed · ${overdue??0} overdue${(openOps??0)>0?` · ${openOps} open operational events`:""}`,
   href:"/dashboard/publishing/recovery",
   action:"Resolve",
  });
 }
 if(accountsAttention!==null&&accountsAttention>0){
  exceptions.push({
   id:"social-accounts-attention",
   icon:"users",
   title:"Channels needing reconnect or token review",
   detail:`${accountsAttention} social account${accountsAttention===1?"":"s"} disconnected, erroring, or expiring soon.`,
   href:"/dashboard/social-accounts?filter=attention",
   action:"Inspect",
  });
 }
 if(followupsDue!==null&&followupsDue>0){
  exceptions.push({
   id:"crm-followups-due",
   icon:"briefcase",
   title:"Due CRM follow-ups",
   detail:`${followupsDue} open follow-up${followupsDue===1?"":"s"} due today or overdue.`,
   href:"/dashboard/crm?view=followups",
   action:"Review",
  });
 }
 if(knowledgePending!==null&&knowledgePending>0){
  exceptions.push({
   id:"brand-knowledge-pending",
   icon:"brain",
   title:"Unapproved Brand Brain items",
   detail:`${knowledgePending} extracted knowledge item${knowledgePending===1?"":"s"} waiting for review.`,
   href:"/dashboard/intelligence",
   action:"Approve",
  });
 }

 const role=userPrefsResult?.data?.role??session.user.user_metadata.arstar_profile_role;
 const goals=Array.isArray(userPrefsResult?.data?.objectives)&&userPrefsResult.data.objectives.length?userPrefsResult.data.objectives:session.user.user_metadata.arstar_profile_goals;
 const preferredWorkflows=Array.isArray(userPrefsResult?.data?.preferred_workflows)?userPrefsResult.data.preferred_workflows:(Array.isArray(session.user.user_metadata.arstar_preferred_workflows)?session.user.user_metadata.arstar_preferred_workflows:[]);
 const challenges=Array.isArray(userPrefsResult?.data?.challenges)?userPrefsResult.data.challenges:(Array.isArray(session.user.user_metadata.arstar_current_challenges)?session.user.user_metadata.arstar_current_challenges:[]);
 const skippedSteps=Array.isArray(userPrefsResult?.data?.onboarding_skipped_steps)?userPrefsResult.data.onboarding_skipped_steps:(Array.isArray(session.user.user_metadata.arstar_onboarding_skipped_steps)?session.user.user_metadata.arstar_onboarding_skipped_steps:[]);
 const cseOptOut=Boolean(userPrefsResult?.data?.cse_opt_out);
 const prefDismissed=Array.isArray(userPrefsResult?.data?.dismissed_rec_keys)?userPrefsResult.data.dismissed_rec_keys:[];
 const dismissedKeys=[...new Set([...(dismissedSuccessResult.data??[]).map(r=>String(r.target_key)),...prefDismissed])];
 const leadsWithoutOutcome=countValue(openLeadsNoOutcomeResult)??0;
 const aiPct=usageSummary&&usageSummary.usage.ai_actions!==null&&usageSummary.limits.ai_actions!==null&&usageSummary.limits.ai_actions>0?Math.round((usageSummary.usage.ai_actions/usageSummary.limits.ai_actions)*100):null;
 const successRecs=generateCustomerSuccessRecommendations({
  brandCount:brands.length,
  connectedAccounts:connected.length,
  draftCount:drafts??0,
  scheduledCount:queued??0,
  recoveryIssuesCount:publishingIssueCount,
  followupsDueCount:followupsDue??0,
  unapprovedKnowledgeCount:knowledgePending??0,
  leadsWithoutOutcomeCount:leadsWithoutOutcome,
  aiUsagePct:aiPct,
  storageUsagePct:usageSummary?.storageThreshold.usedPct??null,
  role:typeof role==="string"?role:null,
  experienceLevel:typeof userPrefsResult?.data?.experience_level==="string"?userPrefsResult.data.experience_level:null,
  goals:Array.isArray(goals)?goals.map(String):[],
  preferredWorkflows:preferredWorkflows.map(String),
  challenges:challenges.map(String),
  automationPreference:typeof userPrefsResult?.data?.automation_preference==="string"?userPrefsResult.data.automation_preference:null,
  skippedSteps:skippedSteps.map(String),
  dismissedKeys,
 });
 const focus=focusLabels(role,goals);
 const recommendations=goalRecommendations(goals);
 const tools=prioritizeTools([
  {label:"Design Studio",href:"/dashboard/design-studio",description:"Create editable graphics"},
  {label:"Plan Studio",href:"/ideation-studio",description:"Organize ideas and campaigns"},
  {label:"Brand Intelligence",href:"/dashboard/intelligence",description:"Develop your brand knowledge"},
  {label:"Library",href:"/dashboard/content",description:"Find your content and drafts"},
  {label:"CRM",href:"/dashboard/crm",description:"Manage customer opportunities"},
  {label:"AI Agents",href:"/dashboard/agents",description:"Explore authorized assistants"},
  {label:"Pilot Demos",href:"/dashboard/pilot-demos",description:"Walk through 3 realistic workflows"},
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
 <header className="ar-flow-heading"><div><p className="ar-flow-date">{day}</p><h1>{brands.length?greeting:"Welcome to ARSTARCOM"}</h1><p>{brands.length?"Exceptions and actions appear first so nothing slips.":"Set up your first brand to start creating."}</p></div><Link className="ar-flow-primary" href={brands.length?"/dashboard/content-studio":"/dashboard/brands?setup=1"}><AppIcon name="plus" size={18}/>{brands.length?"Create post":"Create brand"}</Link></header>
 {(!brands.length||(!accountsResult.error&&!connected.length))&&<section className="ar-flow-panel"><div className="ar-flow-section-head"><h2>Get started</h2></div><div className="ar-flow-list">{steps.map(s=><Link key={s.title} href={s.href} className="ar-flow-task"><AppIcon name={s.done===true?"calendar-check":"plus"} size={19}/><div><strong>{s.title}</strong><small>{s.description}</small></div><span>{s.done===true?"Done":s.action}</span></Link>)}</div></section>}
 <WorkflowLauncher key={activeWorkspace?.id??"no-brand"} brands={brands.map(b=>({id:b.id,name:b.name}))} accounts={connected.map(a=>({id:a.id,brand_id:a.brand_id,platform:a.platform,account_name:a.account_name??null,username:a.username??null}))}/>
 {brands.length>0&&<>
 <section className="ar-flow-panel" aria-label="Exception triage">
  <div className="ar-flow-section-head">
   <div><h2>Attention first</h2><small>{exceptions.length?`${exceptions.length} active exception queue${exceptions.length===1?"":"s"}`:"No blockers across publishing, channels, CRM, or Brand Brain"}</small></div>
   <Link href="/dashboard/pilot-demos">Pilot demos</Link>
  </div>
  {exceptions.length>0?(
   <div className="ar-flow-list">
    {exceptions.map(item=>(
     <Link key={item.id} href={item.href} className="ar-flow-task">
      <AppIcon name={item.icon} size={18}/>
      <div><strong>{item.title}</strong><small>{item.detail}</small></div>
      <span>{item.action}</span>
     </Link>
    ))}
   </div>
  ):(
   <div className="ar-flow-notice" role="status">
    <AppIcon name="calendar-check" size={18}/>
    <div><strong>All queues healthy</strong><small>Zero failed publishes, reconnect alerts, due follow-ups, or unapproved Brand Brain items.</small></div>
    <Link href="/dashboard/publishing/recovery">Audit log</Link>
   </div>
  )}
 </section>
 {activeWorkspace&&(successRecs.length>0||cseOptOut)&&<CustomerSuccessWidget workspaceId={activeWorkspace.id} recommendations={successRecs} optedOutInitially={cseOptOut}/>}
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
 <PlanUsageMeter state={{planName,paymentStatus:usageSummary?.paymentStatus,usage:{publications:usageSummary?.usage.publications??null,ai_actions:usageSummary?.usage.ai_actions??null,accounts:usageSummary?.usage.accounts??null},limits:{publications:usageSummary?.limits.publications??null,ai_actions:usageSummary?.limits.ai_actions??null,accounts:usageSummary?.limits.accounts??null}}} metrics={["publications","ai_actions","accounts"]} compact/>
 </details></div>;
}
