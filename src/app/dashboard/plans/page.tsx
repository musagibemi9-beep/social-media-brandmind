import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {connectionSlots} from "@/lib/billing/plans";
import {OFFERS,METER_LABELS,AI_PASS} from "@/lib/billing/arstarcom-offers";
export default async function PlansPage({searchParams}:{searchParams:Promise<{saved?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)return <main className="p-8">Sign in to view usage.</main>;
 const {data:profile}=await supabase.auth.getUser();
 const preferred=OFFERS.find(p=>p.key===profile.user?.user_metadata?.arstar_plan_interest);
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
 const quota=connectionSlots({planKey:subs.data?.plan_key,accountLimit:subs.data?.account_limit,used});
 return <main className="ar-plans-compact min-h-screen bg-white px-5 py-10 text-slate-900 sm:px-8">
 <div className="mx-auto max-w-6xl space-y-9">
 <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold tracking-tight">Usage &amp; plans</h1><Link href="/dashboard/onboarding?step=plan" className="rounded-md bg-[#0F52BA] px-4 py-2 text-sm font-semibold text-white">Choose plan</Link></header>
 {params.saved==="1"&&<p role="status" className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">Plan preference saved. No payment or access change.</p>}
 {preferred&&<p className="text-sm">Preferred plan: <strong>{preferred.key==="custom"?"Negotiated":preferred.name}</strong> · not an active subscription</p>}
 <section className="rounded-xl border border-slate-200 p-5" aria-label="Current usage">
 <h2 className="text-xl font-bold">Current usage</h2>
 
 {workspace&&!subs.error&&!accounts.error?<><div className="mt-5 flex justify-between text-sm"><span>Social account slots used</span><span>{quota.used} / {quota.limit}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Social account slots used" aria-valuemin={0} aria-valuemax={quota.limit} aria-valuenow={Math.min(quota.used,quota.limit)}><div className="h-full bg-[#0F52BA]" style={{width:Math.min(100,100*quota.used/quota.limit)+"%"}}/></div><p className="mt-3 text-sm">Brands: {brandIds.length}</p><p className="mt-2 text-sm">Published this month (UTC): {monthly.error||monthly.count===null?"Unavailable":monthly.count}</p></>:<p className="mt-3 text-sm text-slate-600">Current usage unavailable.</p>}
 <Link className="mt-4 inline-block text-sm font-semibold text-[#0F52BA]" href="/dashboard/social-accounts">Manage accounts</Link>
 </section>
 <section aria-label="Subscription options"><h2 className="text-2xl font-bold">Subscriptions</h2><p className="mt-2 text-xs text-slate-600">New plans are not active yet. Your current limits remain unchanged.</p>
 <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 {OFFERS.map(p=><article key={p.key} className="flex flex-col rounded-xl border border-slate-200 p-5"><p className="text-sm font-semibold text-[#0F52BA]">{p.key==="custom"?"Negotiated":p.name}</p><p className="mt-3 text-2xl font-extrabold">{p.monthlyCents===null?"Let's talk":p.monthlyCents===0?"Free":"$"+(p.monthlyCents/100).toFixed(2)}</p>{!!p.monthlyCents&&<p className="text-xs text-slate-500">per month</p>}<div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm"><p>{p.brands===null?"Negotiable brands":p.brands+" brand"+(p.brands===1?"":"s")}</p><p>{p.storageMB===null?"Negotiable storage":p.storageMB>=1000?p.storageMB/1000+" GB storage":p.storageMB+" MB storage"}</p><p>{p.permissions} AI permissions</p></div></article>)}
 </div>
 <details className="mt-4 rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold">Compare allowances</summary><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Usage</th>{OFFERS.map(p=><th key={p.key} className="p-2">{p.key==="custom"?"Negotiated":p.name}</th>)}</tr></thead><tbody>{(Object.keys(METER_LABELS) as (keyof typeof METER_LABELS)[]).map(k=><tr key={k} className="border-b border-slate-100"><td className="p-2">{METER_LABELS[k]}{k==="workflows"?" (active)":" / month"}</td>{OFFERS.map(p=><td key={p.key} className="p-2">{p.allowances?.[k]?.toLocaleString()??"Negotiable"}</td>)}</tr>)}</tbody></table></div></details>
 </section>
 <section className="rounded-xl border border-slate-200 p-5"><h2 className="text-xl font-bold">{AI_PASS.headline}</h2><p className="mt-2 text-sm">Extend your AI access for just <strong>$0.99</strong>.</p><p className="mt-1 text-sm text-slate-600">{AI_PASS.description}</p><p className="mt-3 text-xs text-slate-500">Purchases unavailable.</p></section>
 <Link href="/dashboard/settings" className="text-sm font-semibold text-[#0F52BA]">Settings</Link>
 </div></main>;
}
