import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {BRANDMIND_PLANS,PROPOSED_PRICING_NOTE,connectionSlots} from "@/lib/billing/plans";
import RequestUpgrade from "./request-upgrade";
export default async function PlansPage(){
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)return <main className="p-8">Sign in to view your workspace plans.</main>;
 const workspaces=await listMyWorkspacesAndBrands();
 const workspace=await getActiveWorkspace(workspaces);
 const brandIds=workspace?.brands.map(b=>b.id)??[];
 const [subs,accountResponse]=await Promise.all([
   workspace?supabase.from("brandmind_workspace_subscriptions").select("plan_key,account_limit,payment_status,updated_at")
     .eq("workspace_id",workspace.id).maybeSingle():Promise.resolve({data:null,error:null}),
   brandIds.length?supabase.from("social_accounts").select("id,status,metadata").in("brand_id",brandIds):
     Promise.resolve({data:[],error:null})
 ]);
 const used=(accountResponse.data??[]).filter(a=>{
   const m=a.metadata && typeof a.metadata==="object"&&!Array.isArray(a.metadata) ? a.metadata as Record<string,unknown> : null;
   return m?.brandmindArchived!==true;
 }).length;
 const quota=connectionSlots({planKey:subs.data?.plan_key,accountLimit:subs.data?.account_limit,used});
 const activePlan=subs.data?.plan_key||"free";
 const usagePercent=Math.min(100,Math.round(quota.used/Math.max(1,quota.limit)*100));
 return <main className="bm-saas-plans-page min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-9 text-[#1B3764] lg:px-10">
 <div className="mx-auto max-w-6xl">
  <header className="bm-pricing-hero rounded-[25px] bg-[#1B3764] px-7 py-8 text-white sm:px-10">
   <p className="text-xs font-bold uppercase tracking-[.2em] text-[#FFC17B]">BrandMind · Account plans</p>
   <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Plans that grow with you</h1>
   <p className="bm-plans-intro">Manage more social accounts and brands in one workspace.</p>
   
   <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-bold">
    <span className="rounded-full border border-white/20 px-4 py-2">Workspace: {workspace?.name??"None selected"}</span>
    <span className="rounded-full border border-[#F39530]/60 px-4 py-2">{quota.used} / {quota.limit} account slots used</span>
    <span className="rounded-full border border-white/20 px-4 py-2">{activePlan==="legacy"?"Early-access legacy":activePlan} plan</span>
   </div>
  </header>
  <div className="bm-plan-usage" aria-label="Social account usage">
    <div className="bm-plan-usage-heading">
      <div><span>Connected account capacity</span><strong>{quota.used} of {quota.limit} slots</strong></div>
      <Link href="/dashboard/social-accounts">Manage accounts ↗</Link>
    </div>
    <div className="bm-plan-meter" role="progressbar" aria-label="Used account slots" aria-valuenow={quota.used} aria-valuemin={0} aria-valuemax={quota.limit}>
      <div style={{ width: `${usagePercent}%` }} />
    </div>
    <p>{quota.remaining ? `${quota.remaining} slots available` : "Account limit reached"}</p>
  </div>
  <div className="bm-plan-disclosure"><span aria-hidden="true">ⓘ</span><span>{PROPOSED_PRICING_NOTE} No checkout is active.</span></div>
  <section className="bm-plan-grid mt-7 grid gap-5 lg:grid-cols-3" aria-label="Subscription options">
   {BRANDMIND_PLANS.map(plan=><article key={plan.key}
     className="bm-pricing-card flex flex-col rounded-[24px] border border-[#CBD8E5] bg-white p-7 shadow-[0_15px_36px_#1B376410] transition duration-300 hover:-translate-y-1 hover:border-[#F39530]" data-current={activePlan===plan.key}>
    <div className="flex min-h-8 items-center justify-between gap-3">
      <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#AC6E2D]">{plan.name}</p>
      {activePlan===plan.key && <span className="bm-current-plan">Current plan</span>}
    </div>
    <h2 className="mt-4 text-3xl font-extrabold text-[#1B3764]">
     {plan.monthlyUGX===0?"Free":"UGX "+plan.monthlyUGX?.toLocaleString("en-UG")}
     {plan.monthlyUGX!==0&&<span className="ml-1 text-xs font-normal text-[#667F97]">/month</span>}
    </h2>
    <p className="mt-2 text-sm leading-6 text-[#526A82]">{plan.description}</p>
    <p className="bm-plan-limit mt-6 border-t border-[#E2E9F0] pt-5 text-2xl font-extrabold">{plan.accountLimit} <span className="text-xs font-medium text-[#6B8095]">social account slots</span></p>
    <ul className="bm-plan-benefits mt-4 flex-1 space-y-3">{plan.included.map(item=><li key={item} className="text-xs leading-6 text-[#425D76]"><span className="mr-2 text-[#C8812F]">✓</span>{item}</li>)}</ul>
    {plan.key==="free" ? <Link href="/dashboard/social-accounts" className="mt-5 block rounded-xl border border-[#1B3764] px-4 py-3 text-center text-sm font-bold text-[#1B3764] hover:bg-[#EFF4F8]">Manage connected accounts</Link>
    :workspace?<RequestUpgrade workspaceId={workspace.id} planKey={plan.key==="creator"?"creator":"studio"}/>
    :<p className="mt-4 text-xs text-[#556E82]">Create a workspace first.</p>}
   </article>)}
  </section>
  <details className="bm-plan-help mt-6 text-xs leading-6 text-[#63778B]"><summary className="cursor-pointer">Plan details</summary><p className="mt-2">Extra slots require verified payment integration. Platform API permissions still apply. Existing connections stay saved.</p></details>
  <Link href="/dashboard/social-accounts" className="mt-6 inline-block text-sm font-semibold text-[#1B3764] underline underline-offset-4">Back to connected accounts</Link>
 </div>
 </main>;
}
