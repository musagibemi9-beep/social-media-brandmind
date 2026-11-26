import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {PROFILE_ROLES,PROFILE_TOOLS,PROFILE_COUNTS,PROFILE_CHANNELS,profilePreferences} from "@/lib/workspaces/experience-profile";
const validSegment=(value:unknown):value is "personal"|"business"=>value==="personal"||value==="business";

async function chooseSegment(form:FormData){
 "use server";
 const segment=form.get("segment");
 const back="/dashboard/onboarding?error=1";
 if(!validSegment(segment))redirect(back);
 const supabase=await createClient();
 const {data:session}=await supabase.auth.getUser();
 if(!session.user)redirect("/login?next=%2Fdashboard%2Fonboarding");
 const {data,error}=await supabase.auth.updateUser({data:{arstar_onboarding_segment:segment}});
 if(error||!data.user)redirect(back);
 const existing=(await listMyWorkspacesAndBrands()).some(w=>w.brands.length>0);
 redirect(existing?"/dashboard/settings":"/dashboard/onboarding?step=preferences");
}
async function savePreferences(form:FormData){
 "use server";
 const supabase=await createClient();const {data:session}=await supabase.auth.getUser();if(!session.user)redirect("/login");
 const {error}=await supabase.auth.updateUser({data:profilePreferences(form)});if(error)redirect("/dashboard/onboarding?step=preferences&error=1");
 const existing=(await listMyWorkspacesAndBrands()).some(w=>w.brands.length>0);redirect(existing?"/dashboard/settings":"/dashboard/brands?setup=1");
}
export default async function OnboardingPage({searchParams}:{searchParams:Promise<{step?:string;mode?:string;error?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();
 const {data}=await supabase.auth.getUser();
 if(!data.user)redirect("/login?next=%2Fdashboard%2Fonboarding");
 const current=data.user.user_metadata.arstar_onboarding_segment;
 const existing=(await listMyWorkspacesAndBrands()).some(w=>w.brands.length>0);
 // Preserve old links without making a commercial choice part of onboarding.
 if(params.step==="plan"){
  if(existing)redirect("/dashboard/plans#extensions");
  if(validSegment(current))redirect("/dashboard/brands?setup=1");
  redirect("/dashboard/onboarding");
 }
 if(params.step==="preferences"){
  const meta=data.user.user_metadata;
  const chosenTools=Array.isArray(meta.arstar_profile_tools)?meta.arstar_profile_tools:[],chosenChannels=Array.isArray(meta.arstar_profile_channels)?meta.arstar_profile_channels:[];
  return <section className="ar-onboarding-preferences mx-auto max-w-3xl px-4 py-6 sm:px-6"><header><h1>Make ARSTARCOM yours</h1><p>Tell us how you work. These optional choices personalize your shortcuts, not your access or fees.</p></header>
   {params.error&&<p role="alert">Preferences could not be saved. Try again or skip.</p>}
   <form action={savePreferences}>
    <fieldset><legend>How would you describe yourself?</legend><div className="ar-preference-grid">{PROFILE_ROLES.map(item=><label key={item.key}><input type="radio" name="role" value={item.key} defaultChecked={meta.arstar_profile_role===item.key}/><span>{item.label}</span></label>)}</div></fieldset>
    <fieldset><legend>What tools do you already use?</legend><div className="ar-preference-grid">{PROFILE_TOOLS.map(item=><label key={item.key}><input type="checkbox" name="tools" value={item.key} defaultChecked={chosenTools.includes(item.key)}/><span>{item.label}</span></label>)}</div></fieldset>
    <fieldset><legend>How many social accounts do you manage?</legend><div className="ar-preference-grid">{PROFILE_COUNTS.map(item=><label key={item}><input type="radio" name="count" value={item} defaultChecked={meta.arstar_profile_count===item}/><span>{item}</span></label>)}</div></fieldset>
    <fieldset><legend>Which channels matter to you?</legend><p>Selections are preferences, not connected accounts or supported-provider promises.</p><div className="ar-preference-grid">{PROFILE_CHANNELS.map(item=><label key={item}><input type="checkbox" name="channels" value={item} defaultChecked={chosenChannels.includes(item)}/><span>{item}</span></label>)}</div></fieldset>
    <div className="ar-preference-actions"><button type="submit">Save and continue</button><Link href={existing?"/dashboard/settings":"/dashboard/brands?setup=1"}>{existing?"Cancel":"Skip"}</Link></div>
   </form>
  </section>;
 }
 return <main className="mx-auto max-w-3xl px-4 py-6 text-slate-900 sm:px-6">
  <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
   {!existing&&<nav aria-label="Setup progress" className="mb-6 flex flex-wrap gap-2 text-xs font-medium">
    <span aria-current="step" className="rounded-full bg-[#0F52BA] px-3 py-1.5 text-white">Account type</span>
    <span className="rounded-full bg-slate-100 px-3 py-1.5">Brand</span><span className="rounded-full bg-slate-100 px-3 py-1.5">Social accounts</span>
   </nav>}
   {params.error&&<p role="alert" className="mb-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Your choice could not be saved. Try again.</p>}
   <h1 className="text-2xl font-bold tracking-tight">Who are you managing?</h1>
   <p className="mt-2 text-sm text-slate-600">{existing?"Update how you use ARSTARCOM.":"Set up your free ARSTARCOM account. No credit card needed."}</p>
   <form action={chooseSegment} className="mt-5">
    <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="sr-only">Account type</legend>
     {([{key:"personal",title:"Personal",description:"Manage your own profile, content and audience."},{key:"business",title:"Business",description:"Manage a company, organisation or client brands."}] as const).map(item=><label key={item.key} className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-4 focus-within:ring-2 focus-within:ring-[#0F52BA] has-[:checked]:border-[#0F52BA]"><input type="radio" required name="segment" value={item.key} defaultChecked={current===item.key} className="mt-1 accent-[#0F52BA]"/><span><strong className="block text-base">{item.title}</strong><span className="mt-1 block text-sm text-slate-600">{item.description}</span></span></label>)}
    </fieldset>
    <div className="mt-5 flex items-center gap-3"><button className="rounded-md bg-[#0F52BA] px-5 py-2.5 text-sm font-semibold text-white">{existing?"Save":"Continue"}</button>{existing&&<Link href="/dashboard/settings" className="text-sm text-[#0F52BA] underline">Cancel</Link>}</div>
   </form>
  </section>
 </main>;
}
