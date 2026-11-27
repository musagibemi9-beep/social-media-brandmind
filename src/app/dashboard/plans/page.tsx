import Link from "next/link";
import RecordedPlanUsage from "@/components/recorded-plan-usage";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {connectionSlots} from "@/lib/billing/plans";
import {recommendExtensions} from "@/lib/billing/extension-recommendations";
import {OFFERS,METER_LABELS,AI_PASS,CORE_MODULES,EXTENSION_CATEGORIES,CLOUD_IMPORT_STARTER} from "@/lib/billing/arstarcom-offers";
export default async function PlansPage(){
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)return <main className="p-8">Sign in to view usage.</main>;
 const {data:profile}=await supabase.auth.getUser();
 const preferred=OFFERS.find(p=>p.key===profile.user?.user_metadata?.arstar_plan_interest&&p.key!=="free");
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brandIds=workspace?.brands.map(b=>b.id)??[];
 const [subs,accounts]=await Promise.all([
 workspace?supabase.from("brandmind_workspace_subscriptions").select("plan_key,account_limit").eq("workspace_id",workspace.id).maybeSingle():Promise.resolve({data:null,error:null}),
 brandIds.length?supabase.from("social_accounts").select("id,metadata").in("brand_id",brandIds):Promise.resolve({data:[],error:null})
 ]);
 const used=(accounts.data??[]).filter(a=>{const m=a.metadata&&typeof a.metadata==="object"&&!Array.isArray(a.metadata)?a.metadata as Record<string,unknown>:null;return m?.brandmindArchived!==true}).length;
 const now=new Date();const monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString();
 const monthEnd=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString();
 const monthly=workspace ? await supabase.from("arstar_publication_usage").select("target_id",{count:"exact",head:true}).eq("workspace_id",workspace.id).gte("published_at",monthStart).lt("published_at",monthEnd) : {count:0,error:null};
 const extensionResult=workspace?await supabase.from("arstar_extension_grants").select("id,extension_key,units,starts_at,expires_at,revoked_at").eq("workspace_id",workspace.id).order("expires_at",{ascending:true}):{data:[],error:null};
 const activeExtensions=(extensionResult.data??[]).filter(g=>!g.revoked_at&&Date.parse(g.starts_at)<=now.getTime()&&Date.parse(g.expires_at)>now.getTime());
 const suggestions=extensionResult.error?[]:recommendExtensions({role:profile.user?.user_metadata?.arstar_profile_role,goals:profile.user?.user_metadata?.arstar_profile_goals,activeKeys:activeExtensions.map(g=>g.extension_key)});
 const extensionLabels:Record<string,string>={advancedBrand:"Advanced brand research",advancedAnalytics:"Legacy external analytics extension",campaigns:"Campaigns",recurringWorkflows:"Recurring workflows",multiBrandCampaigns:"Multi-brand campaigns",bulkDesign:"Bulk design",teamWorkflows:"Team workflows",crm:"CRM",customerEmailDraft:"Customer email drafts",customerEmailSend:"Customer email sending",customerMessaging:"Customer messaging",conversionAnalytics:"Conversion analytics",storageMB:"Storage (MB)",brands:"Additional brands",socialAccounts:"Additional social accounts",publications:"Additional publications",teamMembers:"Additional team members",aiActions:"Additional AI actions"};
 const quota=connectionSlots({planKey:subs.data?.plan_key,accountLimit:subs.data?.account_limit,used});
 const currentAccess=subs.error?"Unavailable":!workspace?"Free access":!subs.data||subs.data.plan_key==="free"?"Free access":subs.data.plan_key==="legacy"?"Existing access":subs.data.plan_key==="creator"?"Existing Creator access":subs.data.plan_key==="studio"?"Existing Studio access":"Existing access";
 return <main className="ar-plans-compact min-h-screen bg-white px-4 py-6 text-slate-900 sm:px-6">
 <div className="mx-auto max-w-6xl space-y-6">
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold tracking-tight">Usage &amp; extensions</h1><p className="mt-1 text-sm text-slate-600">Use ARSTARCOM for free. Add more capabilities when you need them.</p></div><Link href="#extensions" className="rounded-md border border-[#0F52BA] px-4 py-2 text-sm font-semibold text-[#0F52BA]">Explore extensions</Link></header>
 <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Your access">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Your ARSTARCOM account</h2><span className="rounded-md bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-900">{currentAccess}</span></div>
 <p className="mt-1 text-sm text-slate-600">Core software access does not require a new paid package. Existing allowances are preserved.</p>
 <div className="mt-3"><RecordedPlanUsage rows={[
 {key:"accounts",label:"Social accounts",used:workspace&&!subs.error&&!accounts.error?quota.used:null,limit:workspace&&!subs.error&&!accounts.error?quota.limit:undefined,href:"/dashboard/social-accounts",action:"Manage"},
 {key:"brands",label:"Brands",used:workspace?brandIds.length:null,href:"/dashboard/brands",action:"Manage"},
 {key:"publications",label:"Publications",used:workspace&&!monthly.error?monthly.count:null,unit:"this month (UTC)"},
 {key:"ai",label:"AI actions",used:null},
 {key:"reports",label:"Automated report runs",used:null},
 {key:"campaigns",label:"Campaigns",used:null},
 {key:"storage",label:"Storage",used:null}
 ]}/></div></section>
 <section className="rounded-xl border border-slate-200 p-4 sm:p-5"><h2 className="text-lg font-bold">Your extensions</h2>{extensionResult.error?<p role="alert" className="mt-2 text-sm text-slate-600">Extension records are unavailable.</p>:activeExtensions.length?<div className="mt-3 space-y-2">{activeExtensions.map(g=><div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-sm"><div><strong>{extensionLabels[g.extension_key]??"Extension"}</strong><p className="text-xs text-slate-600">Recorded units: {g.units} · Expires {new Date(g.expires_at).toLocaleDateString("en-GB",{timeZone:"Africa/Kampala"})}</p></div><span className="text-xs font-medium">Recorded grant</span></div>)}</div>:<p className="mt-2 text-sm text-slate-600">No current extension grants recorded.</p>}<p className="mt-2 text-xs text-slate-600">Purchasing and activation are not available yet. Recorded grants do not alter your existing access until enforcement is verified.</p>{preferred&&<p className="mt-2 text-xs text-slate-600">Previously saved interest: {preferred.key==="custom"?"Negotiated":preferred.name}. This is not an active extension.</p>}</section>
 {suggestions.length>0&&<section className="ar-value-recommendations rounded-lg border border-slate-200 p-3" aria-label="Recommended optional extensions"><div className="flex flex-wrap items-center justify-between gap-2"><h2>Relevant extensions</h2><Link className="text-xs text-[#0F52BA]" href="/dashboard/onboarding?step=goals">Edit objectives</Link></div><p className="mt-1 text-xs text-slate-600">Based on your saved preferences. Optional, planned capabilities; no purchase required or available yet.</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{suggestions.map(item=><article key={item.key} className="rounded-md border border-slate-200 p-2"><small className="text-xs text-slate-600">{item.category}</small><h3 className="text-sm font-semibold">{item.name}</h3><p className="mt-1 text-xs">{item.benefit}</p></article>)}</div></section>}
 <section aria-label="Free core software" className="rounded-xl border border-slate-200 p-4 sm:p-5">
 <h2 className="text-lg font-bold">What is included</h2><p className="mt-1 text-sm text-slate-600">The core tools remain free. Additional value is optional. Availability depends on the tools and integrations currently supported.</p>
 <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Tool</th><th className="p-2">Free core</th><th className="p-2">Optional added value</th></tr></thead><tbody>{CORE_MODULES.map(item=><tr key={item.name} className="border-b border-slate-100"><th scope="row" className="p-2 font-semibold">{item.name}</th><td className="p-2">{item.included}</td><td className="p-2 text-slate-600">{item.extra}</td></tr>)}</tbody></table></div>
 <details className="mt-4 rounded-md border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold">Planned included allowances</summary><p className="mt-2 text-xs text-slate-600">Proposed limits, not active account balances. Your actual access is shown above.</p><dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">{[{label:"Brands",value:"1"},{label:"Social accounts",value:"4"},{label:"Storage",value:"100 MB"},{label:"External AI actions",value:"50 / month"},{label:"Publications",value:"60 / month"},{label:"Direct cloud imports",value:CLOUD_IMPORT_STARTER.included+" starter imports"}].map(item=><div key={item.label}><dt className="text-xs text-slate-600">{item.label}</dt><dd className="font-semibold">{item.value}</dd></div>)}</dl></details>
 </section>
 <section id="extensions" aria-label="Optional extensions" className="scroll-mt-6"><h2 className="text-xl font-bold">Explore extensions</h2><p className="mt-1 text-sm text-slate-600">Optional additions, not a requirement to use the software. Planned capabilities are shown for information only.</p>
 <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 {EXTENSION_CATEGORIES.map(item=><article key={item.key} className="rounded-lg border border-slate-200 border-t-[#D4A63A] p-4"><h3 className="font-semibold text-[#0F52BA]">{item.name}</h3><p className="mt-1 text-sm font-medium">{item.benefit}</p><div className="mt-3 space-y-3">{item.items.map(extension=><div key={extension.name} className="border-t border-slate-100 pt-2"><h4 className="text-sm font-semibold">{extension.name}</h4><p className="mt-0.5 text-xs text-slate-600">{extension.description}</p></div>)}</div><p className="mt-3 text-xs text-slate-600">Not available for purchase yet</p></article>)}
 </div>
 <article className="mt-3 rounded-lg border border-slate-200 p-4"><h3 className="font-semibold">AI action extension</h3><p className="mt-1 text-sm">Proposed: ${(AI_PASS.priceCents/100).toFixed(2)} for {AI_PASS.additionalActions} additional actions over {AI_PASS.days} days.</p><p className="mt-2 text-xs text-slate-600">Purchases unavailable.</p></article>
 </section>
 <section aria-label="Optional value packages"><h2 className="text-xl font-bold">Value packages</h2><p className="mt-1 text-sm text-slate-600">Optional bundles of additional capabilities. Proposed pricing; not active subscriptions.</p>
 <div className="mt-4 grid gap-3 sm:grid-cols-3">
 {OFFERS.filter(p=>p.key!=="free").map(p=><article key={p.key} className="flex flex-col rounded-lg border border-slate-200 border-t-[#D4A63A] p-4"><h3 className="font-semibold text-[#0F52BA]">{p.key==="custom"?"Negotiated":p.name}</h3><p className="mt-1 text-xs text-slate-600">{p.purpose}</p><p className="mt-2 text-xl font-bold">{p.monthlyCents===null?"By agreement":"$"+(p.monthlyCents/100).toFixed(2)}</p>{!!p.monthlyCents&&<p className="text-xs text-slate-600">per month</p>}<div className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-sm"><p>{p.brands===null?"Negotiated brand capacity":p.brands+" brands total"}</p><p>{p.storageMB===null?"Negotiated storage":p.storageMB/1000+" GB total storage"}</p><p>{p.permissions} AI capabilities</p></div><p className="mt-3 text-xs text-slate-600">Not available for purchase yet</p></article>)}
 </div>
 <details className="mt-3 rounded-lg border border-slate-200 p-4"><summary className="cursor-pointer text-sm font-semibold">Compare proposed total allowances</summary><p className="mt-2 text-xs text-slate-600">These are planned limits, not your current usage or enabled entitlements. Direct cloud imports have a separate shared starter allowance of four completed imports; additional capacity and pricing are not active.</p><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Usage</th>{OFFERS.map(p=><th key={p.key} className="p-2">{p.key==="free"?"Included":p.key==="custom"?"Negotiated":p.name}</th>)}</tr></thead><tbody>{(Object.keys(METER_LABELS) as (keyof typeof METER_LABELS)[]).filter(k=>!["canvaImports","driveImports","adobeImports"].includes(k)).map(k=><tr key={k} className="border-b border-slate-100"><td className="p-2">{METER_LABELS[k]}{k==="workflows"?" (active)":" / month"}</td>{OFFERS.map(p=><td key={p.key} className="p-2">{p.allowances?.[k]?.toLocaleString()??"Negotiable"}</td>)}</tr>)}</tbody></table></div></details>
 </section>
 <Link href="/dashboard/settings" className="text-sm font-semibold text-[#0F52BA]">Settings</Link>
 </div></main>;
}
