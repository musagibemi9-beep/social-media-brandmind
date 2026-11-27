import {redirect} from "next/navigation";
import Link from "next/link";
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
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","publishing").lte("updated_at",cutoff),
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
 return <div className="bm-operational-home ar-home-v2">
 <header className="bm-oh-heading"><div><h1>{brands.length?greeting:"Welcome to ARSTARCOM"}</h1><p>{day}{activeWorkspace&&brands.length?" · "+activeWorkspace.name:""}</p></div>{!brands.length&&<Link className="bm-oh-primary" href="/dashboard/brands?setup=1">Create brand</Link>}</header>
 {(!brands.length||(!accountsResult.error&&!connected.length))&&<section className="ar-home-section"><div className="ar-home-section-heading"><h2>First steps</h2><Link href="/dashboard/settings?view=preferences">Preferences</Link></div><div className="ar-home-tools">{steps.map(s=><Link className="ar-home-card" key={s.title} href={s.href}><strong>{s.title}{s.done===true?" ✓":""}</strong><small>{s.description}</small><span>{s.action}</span></Link>)}</div></section>}
 {brands.length>0&&<><section className="ar-home-action-strip" aria-label="Next actions"><Link href="/dashboard/onboarding?mode=edit&step=goals"><strong>Your objectives</strong><small>{recommendations.length?recommendations.length+" selected":"Choose your focus"}</small></Link><Link href="/dashboard/analytics"><strong>Performance</strong><small>Review your free insights</small></Link><Link href="/dashboard/calendar"><strong>Upcoming</strong><small>{queued===null?"Unavailable":queued+" destinations"}</small></Link></section>
 <section className="ar-home-section" aria-label="Plan usage"><div className="ar-home-section-heading"><h2>Plan usage</h2><small>Monthly recorded activity</small><Link href="/dashboard/plans">Plans</Link></div><PlanUsageMeter state={{planName,usage:{publications:publicationRecord.error?null:publicationRecord.count,ai_actions:null}}} metrics={["publications","ai_actions"]}/></section>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Weekly pulse</h2><small>Publications: past 7 days · other counts: current</small><Link href="/dashboard/analytics">Insights</Link></div><div className="ar-home-metrics">{[{label:"Publications",value:weekly,href:"/dashboard/social-history"},{label:"Channels",value:accountsResult.error?null:connected.length,href:"/dashboard/social-accounts"},{label:"Drafts",value:drafts,href:"/dashboard/content?status=draft"},{label:"Scheduled",value:queued,href:"/dashboard/calendar"}].map(m=><Link className="ar-home-card" key={m.label} href={m.href}><small>{m.label}</small><strong className="ar-home-number">{m.value??"—"}</strong>{m.value===null&&<small>Unavailable</small>}</Link>)}</div></section>
 {needsRecovery&&<div className="ar-home-notice" role="status"><span>{recoveryUnknown?"Publishing status unavailable.":uncertain+" uncertain · "+failed+" failed · "+overdue+" overdue destinations"}</span><Link href="/dashboard/publishing/recovery">Review publishing</Link></div>}
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Latest drafts <small>· {drafts??"—"} saved</small></h2><Link href="/dashboard/content?status=draft">All drafts</Link></div>{draftsResult.error?<p role="alert">Drafts unavailable.</p>:draftsResult.data?.length?<div className="ar-home-drafts">{draftsResult.data.map(item=><Link key={item.id} href={"/dashboard/content-studio?contentId="+encodeURIComponent(item.id)} className="ar-home-card ar-home-draft"><div><small>{brandMap.get(item.brand_id)??"Brand"} · {dateLabel(item.updated_at)}</small><strong>{item.title||"Untitled draft"}</strong><p>{item.caption||"No caption"}</p></div><div className="ar-home-thumb"><PostCardMedia media={item.media_urls}/></div></Link>)}</div>:<div className="ar-home-card"><p>No saved drafts yet.</p><Link href="/dashboard/content-studio">Create a post</Link></div>}</section>
 <div className="ar-home-drafts"><section className="ar-home-section"><div className="ar-home-section-heading"><h2>Up next <small>· {queued??"—"} destinations</small></h2><Link href="/dashboard/calendar">Calendar</Link></div><div className="ar-home-card ar-home-queue">{upcomingResult.error?<p role="alert">Upcoming posts unavailable.</p>:upcomingResult.data?.length?upcomingResult.data.map(t=>{const a=accountMap.get(t.social_account_id),item=Array.isArray(t.content_items)?t.content_items[0]:t.content_items;return <Link href={"/dashboard/content-studio?contentId="+encodeURIComponent(t.content_id)} key={t.id}><SocialPlatformIcon platform={a?.platform??""} size={18}/><div><strong>{item?.title||"Untitled post"}</strong><small>{dateLabel(t.scheduled_at)} · {platformNames[a?.platform??""]||a?.platform||"Channel"}</small></div></Link>}):<div className="ar-home-empty"><p>No upcoming destinations.</p><Link href="/dashboard/content-studio">Create a post</Link></div>}</div></section>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Community</h2><Link href="/dashboard/community">Open Community</Link></div><div className="ar-home-card ar-home-empty"><strong>Review engagement</strong><small>View imported post metrics and prepare replies.</small><Link href="/dashboard/crm/inbox">Customer inbox</Link></div></section></div></>}
 {recommendations.length>0&&<section className="ar-home-section"><div className="ar-home-section-heading"><h2>Your objectives</h2><Link href="/dashboard/onboarding?mode=edit&step=goals">Edit</Link></div><div className="ar-home-tools">{recommendations.map(g=><Link className="ar-home-card" key={g.key} href={g.href}><strong>{g.label}</strong><small>{g.action}</small></Link>)}</div></section>}
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Templates</h2><Link href="/dashboard/create?tab=templates">Browse templates</Link></div><div className="ar-home-tools">{POST_TEMPLATES.slice(0,4).map(t=><Link className="ar-home-card" key={t.id} href={"/dashboard/content-studio?templateId="+encodeURIComponent(t.id)}><small>{t.category}</small><strong>{t.name}</strong></Link>)}</div></section>
 <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Recommended tools</h2><Link href="/dashboard/tools">All tools</Link></div><div className="ar-home-tools">{tools.map(t=><Link className="ar-home-card" key={t.href} href={t.href}><strong>{t.label}</strong><small>{t.description}</small></Link>)}</div></section>
 </div>;
}
