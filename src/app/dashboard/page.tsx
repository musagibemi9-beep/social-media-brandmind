import {redirect} from "next/navigation";
import Link from "next/link";
import PostCardMedia from "@/components/post-card-media";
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
  supabase.from("content_items").select("id,brand_id,title,caption,media_urls,status,updated_at").in("brand_id",ids).eq("status","draft").order("updated_at",{ascending:false}).limit(6),
  supabase.from("content_targets").select("id,content_id,social_account_id,scheduled_at,content_items!inner(brand_id,title)").in("content_items.brand_id",ids).eq("status","queued").gte("scheduled_at",iso).order("scheduled_at",{ascending:true}).limit(5),
  supabase.from("content_items").select("id",{count:"exact",head:true}).in("brand_id",ids).eq("status","draft"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","queued").gte("scheduled_at",iso),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","published").gte("published_at",since).lte("published_at",iso),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","publishing").lte("updated_at",cutoff),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","failed"),
  supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",ids).eq("status","queued").lt("scheduled_at",iso)
 ]):[empty,empty,empty,zero,zero,zero,zero,zero,zero] as const;
 const accounts=accountsResult.data??[],connected=accounts.filter(a=>a.status==="connected"&&a.metadata?.brandmindArchived!==true);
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
 const steps=[
  {title:"Create a brand",description:"Organize your content and identity.",done:brands.length>0,href:"/dashboard/brands?setup=1",action:"Create brand"},
  {title:"Connect a channel",description:"Link a social profile when ready.",done:accountsResult.error?null:connected.length>0,href:"/dashboard/social-accounts",action:"Connect channel"},
  {title:"Create a post",description:"Write a draft or design your first graphic.",done:weekly!==null&&weekly>0||drafts!==null&&drafts>0||queued!==null&&queued>0?true:null,href:"/dashboard/content-studio",action:"Create post"}
 ];
 return <div className="bm-operational-home">
  <header className="bm-oh-heading"><div><h1>{brands.length?"Home":"Welcome to ARSTARCOM"}</h1><p className="text-xs text-[var(--ar-ui-muted)]">{day}{activeWorkspace&&brands.length?" · "+activeWorkspace.name:""}</p></div><Link className="bm-oh-primary" href={brands.length?"/dashboard/content-studio":"/dashboard/brands?setup=1"}>{brands.length?"New post":"Create brand"}</Link></header>
  {(!brands.length||(!accountsResult.error&&!connected.length))&&<section className="bm-oh-panel"><div className="bm-oh-section-title"><h2>First steps</h2><Link href="/dashboard/settings">Preferences</Link></div><div className="grid gap-2 sm:grid-cols-3">{steps.map(step=><div key={step.title} className="rounded-lg border border-[var(--ar-ui-line)] bg-[var(--ar-ui-soft)] p-3"><div className="flex items-center justify-between gap-2"><strong className="text-sm">{step.title}</strong>{step.done===true&&<span className="text-xs">Done</span>}</div><p className="my-2 text-xs text-[var(--ar-ui-muted)]">{step.description}</p><Link className="text-xs font-semibold text-[var(--p1-blue)]" href={step.href}>{step.action}</Link></div>)}</div></section>}
  {recommendations.length>0&&<section className="bm-oh-panel"><div className="bm-oh-section-title"><h2>Your objectives</h2><Link href="/dashboard/onboarding?step=goals">Edit</Link></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{recommendations.map(goal=><Link key={goal.key} href={goal.href} className="rounded-md border border-[var(--ar-ui-line)] bg-[var(--ar-ui-soft)] p-2"><strong className="block text-xs">{goal.label}</strong><span className="block text-[11px] text-[var(--ar-ui-muted)]">{goal.action}</span></Link>)}</div></section>}
  <section className="bm-oh-summary"><div className="bm-oh-section-title"><h2>Weekly pulse</h2><span>Publications: rolling 7 days · other counts: current</span><Link href="/dashboard/analytics">Insights</Link></div><div className="bm-oh-metrics">{[{label:"Recorded publications",value:weekly,href:"/dashboard/social-history"},{label:"Connected channels",value:accountsResult.error?null:connected.length,href:"/dashboard/social-accounts"},{label:"Saved drafts",value:drafts,href:"/dashboard/content?status=draft"},{label:"Upcoming destinations",value:queued,href:"/dashboard/calendar"}].map(m=><Link key={m.label} href={m.href}><span>{m.label}</span><strong>{m.value===null?"—":m.value}</strong>{m.value===null&&<small>Unavailable</small>}</Link>)}</div></section>
  {needsRecovery&&<div className="bm-oh-alert" role="status"><span>{recoveryUnknown?"Publishing recovery counts unavailable.":uncertain+" uncertain · "+failed+" failed · "+overdue+" overdue destinations"}</span><Link href="/dashboard/publishing/recovery">Review publishing</Link></div>}
  <section className="bm-oh-panel ar-overview-posts"><div className="bm-oh-section-title"><h2>Latest drafts</h2><Link href="/dashboard/content?status=draft">All drafts</Link></div>{draftsResult.error?<p role="alert">Drafts unavailable.</p>:draftsResult.data?.length?<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{draftsResult.data.map(item=><Link key={item.id} href={"/dashboard/content-studio?contentId="+encodeURIComponent(item.id)} className="ar-post-summary"><PostCardMedia media={item.media_urls}/><div className="ar-post-meta"><span>{brandMap.get(item.brand_id)??"Brand"}</span><span className="bm-oh-status" data-status={item.status}>{item.status}</span></div><strong>{item.title||"Untitled draft"}</strong><p>{item.caption||"No caption"}</p><small>{dateLabel(item.updated_at)}</small></Link>)}</div>:<div className="bm-oh-empty"><p>No saved drafts yet.</p><Link href="/dashboard/content-studio">Create a post</Link></div>}</section>
  <div className="grid gap-3 lg:grid-cols-2"><section className="bm-oh-panel"><div className="bm-oh-section-title"><h2>Up next</h2><Link href="/dashboard/calendar">Calendar</Link></div>{upcomingResult.error?<p role="alert">Upcoming posts unavailable.</p>:upcomingResult.data?.length?<div className="bm-oh-queue">{upcomingResult.data.map(t=>{const a=accountMap.get(t.social_account_id);const item=Array.isArray(t.content_items)?t.content_items[0]:t.content_items;return <Link href={"/dashboard/content-studio?contentId="+encodeURIComponent(t.content_id)} className="bm-oh-channel" key={t.id}><SocialPlatformIcon platform={a?.platform??""} size={18}/><div><strong>{item?.title||"Untitled post"}</strong><small>{dateLabel(t.scheduled_at)} · {platformNames[a?.platform??""]||a?.platform||"Channel"}</small></div></Link>})}</div>:<div className="bm-oh-empty"><p>No upcoming scheduled destinations.</p><Link href="/dashboard/calendar">Open calendar</Link></div>}</section>
  <section className="bm-oh-panel"><div className="bm-oh-section-title"><h2>Community</h2><Link href="/dashboard/community">Review engagement</Link></div><div className="bm-oh-empty"><p>Review customer conversations in your connected inbox.</p><small>Social comment and mention totals are not available here yet.</small><Link href="/dashboard/crm/inbox">Open inbox</Link></div></section></div>
  <section className="bm-oh-panel"><div className="bm-oh-section-title"><h2>Recommended tools</h2><Link href="/dashboard/tools">All tools</Link></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{tools.map(t=><Link key={t.href} href={t.href} className="rounded-lg border border-[var(--ar-ui-line)] bg-[var(--ar-ui-soft)] p-3"><strong className="text-sm">{t.label}</strong><p className="mt-1 text-xs text-[var(--ar-ui-muted)]">{t.description}</p></Link>)}</div></section>
  <section className="bm-oh-panel"><div className="bm-oh-section-title"><h2>Connected channels</h2><Link href="/dashboard/social-accounts">Manage</Link></div>{accountsResult.error?<p role="alert">Channels unavailable.</p>:connected.length?connected.slice(0,8).map(a=><div className="bm-oh-channel" key={a.id}><SocialPlatformIcon platform={a.platform} size={18}/><div><strong>{a.account_name||a.username||a.platform}</strong><small>{brandMap.get(a.brand_id)??"Brand"} · {platformNames[a.platform]||a.platform}</small></div><span className="bm-oh-connected" aria-label="Connected"/></div>):<div className="bm-oh-empty"><p>No connected channels.</p><Link href="/dashboard/social-accounts">Connect a channel</Link></div>}</section>
  <section className="bm-oh-panel bm-oh-brands"><div className="bm-oh-section-title"><h2>Brands</h2><Link href="/dashboard/brands">Manage brands</Link></div><div className="bm-oh-brand-list">{brands.map(b=><Link key={b.id} href={"/dashboard/brands/"+encodeURIComponent(b.id)}><span aria-hidden="true">{b.name.slice(0,2).toUpperCase()}</span><div><strong>{b.name}</strong><small>{accountsResult.error?"Channels unavailable":connected.filter(a=>a.brand_id===b.id).length+" connected channels"}</small></div></Link>)}</div></section>
 </div>;
}
