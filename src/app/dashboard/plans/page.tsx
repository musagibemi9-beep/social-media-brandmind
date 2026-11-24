import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {connectionSlots} from "@/lib/billing/plans";
import {OFFERS,METER_LABELS,AI_PASS} from "@/lib/billing/arstarcom-offers";
export default async function PlansPage(){
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)return <main className="p-8">Sign in to view your workspace.</main>;
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brandIds=workspace?.brands.map(b=>b.id)??[];
 const [subs,accounts]=await Promise.all([
 workspace?supabase.from("brandmind_workspace_subscriptions").select("plan_key,account_limit").eq("workspace_id",workspace.id).maybeSingle():Promise.resolve({data:null,error:null}),
 brandIds.length?supabase.from("social_accounts").select("id,metadata").in("brand_id",brandIds):Promise.resolve({data:[],error:null})
 ]);
 const used=(accounts.data??[]).filter(a=>{const m=a.metadata&&typeof a.metadata==="object"&&!Array.isArray(a.metadata)?a.metadata as Record<string,unknown>:null;return m?.brandmindArchived!==true}).length;
 const now=new Date();const monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString();
 const monthly=brandIds.length?await supabase.from("content_targets").select("id,content_items!inner(brand_id)",{count:"exact",head:true}).in("content_items.brand_id",brandIds).eq("status","published").gte("published_at",monthStart):{count:0,error:null};
 const quota=connectionSlots({planKey:subs.data?.plan_key,accountLimit:subs.data?.account_limit,used});
 return <main className="min-h-screen bg-white px-5 py-10 text-slate-900 sm:px-8">
 <div className="mx-auto max-w-6xl space-y-9">
 <header><p className="text-sm font-semibold text-[#0F52BA]">ARSTARCOM</p><h1 className="mt-2 text-4xl font-extrabold tracking-tight">Your workspace</h1><p className="mt-2 text-base text-slate-600">Manage for free. Expand as you grow.</p></header>
 <section className="rounded-xl border border-slate-200 p-5" aria-label="Current workspace usage">
 <h2 className="text-xl font-bold">Current usage</h2>
 <p className="mt-1 text-sm text-slate-600">{workspace?.name??"No workspace selected"}</p>
 {workspace&&!subs.error&&!accounts.error?<><div className="mt-5 flex justify-between text-sm"><span>Connected social accounts</span><span>{quota.used} / {quota.limit}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Connected accounts" aria-valuemin={0} aria-valuemax={quota.limit} aria-valuenow={Math.min(quota.used,quota.limit)}><div className="h-full bg-[#0F52BA]" style={{width:Math.min(100,100*quota.used/quota.limit)+"%"}}/></div><p className="mt-3 text-sm">Brands: {brandIds.length}</p><p className="mt-2 text-sm">Published this month (UTC): {monthly.error||monthly.count===null?"—":monthly.count}</p></>:<p className="mt-3 text-sm text-slate-600">Current usage unavailable.</p>}
 <Link className="mt-4 inline-block text-sm font-semibold text-[#0F52BA]" href="/dashboard/social-accounts">Manage accounts</Link>
 </section>
 <section aria-label="Planned capacity options"><h2 className="text-2xl font-bold">Expand your workspace</h2><p className="mt-2 text-sm text-slate-600">Upcoming plans. Current limits remain unchanged.</p>
 <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 {OFFERS.map(p=><article key={p.key} className="flex flex-col rounded-xl border border-slate-200 p-5"><p className="text-sm font-semibold text-[#0F52BA]">{p.name}</p><h3 className="mt-2 text-2xl font-bold">{p.purpose}</h3><p className="mt-3 text-2xl font-extrabold">{p.monthlyCents===null?"Let's talk":p.monthlyCents===0?"Free":"$"+(p.monthlyCents/100).toFixed(2)}</p>{!!p.monthlyCents&&<p className="text-xs text-slate-500">per month</p>}<div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm"><p>{p.brands===null?"Negotiable brands":p.brands+" brand"+(p.brands===1?"":"s")}</p><p>{p.storageMB===null?"Negotiable storage":p.storageMB>=1000?p.storageMB/1000+" GB storage":p.storageMB+" MB storage"}</p><p>{p.permissions} AI permissions</p></div></article>)}
 </div>
 <details className="mt-4 rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold">Upcoming allowances</summary><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Usage</th>{OFFERS.map(p=><th key={p.key} className="p-2">{p.name}</th>)}</tr></thead><tbody>{(Object.keys(METER_LABELS) as (keyof typeof METER_LABELS)[]).map(k=><tr key={k} className="border-b border-slate-100"><td className="p-2">{METER_LABELS[k]}{k==="workflows"?" (active)":" / month"}</td>{OFFERS.map(p=><td key={p.key} className="p-2">{p.allowances?.[k]?.toLocaleString()??"Negotiable"}</td>)}</tr>)}</tbody></table></div></details>
 </section>
 <section className="rounded-xl border border-slate-200 p-5"><h2 className="text-xl font-bold">{AI_PASS.headline}</h2><p className="mt-2 text-sm">Extend your AI access for just <strong>$0.99</strong>.</p><p className="mt-1 text-sm text-slate-600">{AI_PASS.description}</p><p className="mt-3 text-xs text-slate-500">Coming soon.</p></section>
 <Link href="/dashboard/settings" className="text-sm font-semibold text-[#0F52BA]">Back to settings</Link>
 </div></main>;
}
