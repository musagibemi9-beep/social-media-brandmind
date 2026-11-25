import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {OFFERS,type Tier} from "@/lib/billing/arstarcom-offers";

const validSegment=(value:unknown):value is "personal"|"business"=>value==="personal"||value==="business";
const validPlan=(value:unknown):value is Tier=>OFFERS.some(offer=>offer.key===value);
const planName=(key:Tier)=>key==="custom"?"Negotiated":OFFERS.find(p=>p.key===key)?.name??"Free";
const features:Record<Tier,string[]>={
 free:["Basic planning and design","Social publishing and basic analytics","Manual import and export"],
 pro:["Advanced planning and brand intelligence","Campaign management","Recurring workflows"],
 plus:["Multi-brand campaigns","Bulk design and team workflows","Advanced analytics"],
 custom:["Tailored brand and team capacity","Custom CRM and conversion tools","Negotiated integrations and allowances"],
};
async function chooseSegment(form:FormData){
 "use server";
 const segment=form.get("segment");
 const accountOnly=form.get("mode")==="account";
 const back="/dashboard/onboarding"+(accountOnly?"?mode=account&error=1":"?error=1");
 if(!validSegment(segment))redirect(back);
 const supabase=await createClient();
 const {data:session}=await supabase.auth.getUser();
 if(!session.user)redirect("/login?next=%2Fdashboard%2Fonboarding");
 const {data,error}=await supabase.auth.updateUser({data:{arstar_onboarding_segment:segment}});
 if(error||!data.user)redirect(back);
 const existing=(await listMyWorkspacesAndBrands()).some(w=>w.brands.length>0);
 redirect(existing&&accountOnly?"/dashboard/settings":"/dashboard/onboarding?step=plan");
}
async function choosePlan(form:FormData){
 "use server";
 const plan=form.get("plan");
 if(!validPlan(plan))redirect("/dashboard/onboarding?step=plan&error=1");
 const supabase=await createClient();
 const {data:session}=await supabase.auth.getUser();
 if(!session.user)redirect("/login?next=%2Fdashboard%2Fonboarding");
 const existing=(await listMyWorkspacesAndBrands()).some(w=>w.brands.length>0);
 if(!existing&&!validSegment(session.user.user_metadata.arstar_onboarding_segment))redirect("/dashboard/onboarding");
 // User metadata is a preference only; never use it for entitlement or billing authorization.
 const {data,error}=await supabase.auth.updateUser({data:{arstar_plan_interest:plan}});
 if(error||!data.user)redirect("/dashboard/onboarding?step=plan&error=1");
 redirect(existing?"/dashboard/plans?saved=1":"/dashboard/brands?setup=1");
}

export default async function OnboardingPage({searchParams}:{searchParams:Promise<{step?:string;mode?:string;error?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();
 const {data}=await supabase.auth.getUser();
 if(!data.user)redirect("/login?next=%2Fdashboard%2Fonboarding");
 const current=data.user.user_metadata.arstar_onboarding_segment;
 const interest=data.user.user_metadata.arstar_plan_interest;
 const existing=(await listMyWorkspacesAndBrands()).some(w=>w.brands.length>0);
 const accountOnly=params.mode==="account"&&existing;
 const showPlans=params.step==="plan"&&(existing||validSegment(current));
 return <main className="mx-auto max-w-6xl px-4 py-6 text-slate-900 sm:px-6">
  <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
   {!accountOnly&&<nav aria-label="Setup progress" className="mb-6 flex flex-wrap gap-2 text-xs font-medium">
    <span aria-current={!showPlans?"step":undefined} className={"rounded-full px-3 py-1.5 "+(!showPlans?"bg-[#0F52BA] text-white":"bg-slate-100 text-slate-700")}>Account type</span>
    <span aria-current={showPlans?"step":undefined} className={"rounded-full px-3 py-1.5 "+(showPlans?"bg-[#0F52BA] text-white":"bg-slate-100 text-slate-700")}>Plan</span>
    {!existing&&<><span className="rounded-full bg-slate-100 px-3 py-1.5">Brand</span><span className="rounded-full bg-slate-100 px-3 py-1.5">Social accounts</span></>}
   </nav>}
   {params.error&&<p role="alert" className="mb-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Your choice could not be saved. Try again.</p>}
   {showPlans?<><h1 className="text-2xl font-bold tracking-tight">Choose your plan</h1><p className="mt-2 text-sm text-slate-600">Start with the available access. Pro, Plus and Negotiated are upcoming offers; selecting one does not charge you or change your current limits.</p>
    <form action={choosePlan} className="mt-5">
     <fieldset className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><legend className="sr-only">Plan preference</legend>
     {OFFERS.map(offer=><label key={offer.key} className="flex cursor-pointer flex-col rounded-lg border border-slate-200 bg-white p-4 focus-within:ring-2 focus-within:ring-[#0F52BA] has-[:checked]:border-[#0F52BA]">
      <span className="flex items-center justify-between gap-2"><strong className="text-lg text-slate-950">{planName(offer.key)}</strong><input type="radio" name="plan" value={offer.key} required defaultChecked={validPlan(interest)?interest===offer.key:offer.key==="free"} className="accent-[#0F52BA]"/></span>
      <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-[#0F52BA]">{offer.purpose}</span>
      <span className="mt-3 text-2xl font-bold">{offer.monthlyCents===null?"Custom price":offer.monthlyCents===0?"$0":"$"+(offer.monthlyCents/100).toFixed(2)}</span>
      <span className="text-xs text-slate-500">{offer.monthlyCents===null?"By agreement":"per month"}</span>
      <span className="mt-4 border-t border-slate-200 pt-3 text-sm">{offer.brands===null?"Negotiated brands":offer.brands+" brand"+(offer.brands===1?"":"s")}</span>
      <span className="mt-1 text-sm">{offer.storageMB===null?"Negotiated storage":offer.storageMB>=1000?offer.storageMB/1000+" GB storage":offer.storageMB+" MB storage"}</span>
      {offer.allowances&&<span className="mt-1 text-sm">{offer.allowances.aiActions.toLocaleString()} AI actions/month</span>}
      <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-700">{features[offer.key].map(feature=><li key={feature}>• {feature}</li>)}</ul>
     </label>)}
     </fieldset>
     <div className="mt-5 flex flex-wrap items-center gap-3"><button type="submit" className="rounded-md bg-[#0F52BA] px-5 py-2.5 text-sm font-semibold text-white">Continue</button><Link href={existing?"/dashboard/plans":"/dashboard/onboarding"} className="text-sm text-[#0F52BA] underline">Back</Link></div>
    </form>
   </>:<><h1 className="text-2xl font-bold tracking-tight">Who are you managing?</h1><p className="mt-2 text-sm text-slate-600">Set up ARSTARCOM for your needs.</p>
    <form action={chooseSegment} className="mt-5">
     {accountOnly&&<input type="hidden" name="mode" value="account"/>}
     <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="sr-only">Account type</legend>
      {([{key:"personal",title:"Personal",description:"Manage your own profile, content and audience."},{key:"business",title:"Business",description:"Manage a company, organisation or client brands."}] as const).map(item=><label key={item.key} className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-4 focus-within:ring-2 focus-within:ring-[#0F52BA] has-[:checked]:border-[#0F52BA]"><input type="radio" required name="segment" value={item.key} defaultChecked={current===item.key} className="mt-1 accent-[#0F52BA]"/><span><strong className="block text-base">{item.title}</strong><span className="mt-1 block text-sm text-slate-600">{item.description}</span></span></label>)}
     </fieldset>
     <div className="mt-5 flex items-center gap-3"><button className="rounded-md bg-[#0F52BA] px-5 py-2.5 text-sm font-semibold text-white">{accountOnly?"Save":"Continue"}</button>{existing&&<Link href="/dashboard/settings" className="text-sm text-[#0F52BA] underline">Cancel</Link>}</div>
    </form>
   </>}
  </section>
 </main>;
}
