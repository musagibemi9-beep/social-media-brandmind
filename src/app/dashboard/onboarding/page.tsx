import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

async function chooseSegment(form: FormData) {
  "use server";
  const segment = form.get("segment");
  if (segment !== "personal" && segment !== "business") redirect("/dashboard/onboarding?error=1");
  const supabase = await createClient();
  const {data:session} = await supabase.auth.getUser();
  if (!session.user) redirect("/login?next=%2Fdashboard%2Fonboarding");
  const { data, error } = await supabase.auth.updateUser({ data: { arstar_onboarding_segment: segment } });
  if (error || !data.user) redirect("/dashboard/onboarding?error=1");
  const existing = (await listMyWorkspacesAndBrands()).some(workspace => workspace.brands.length > 0);
  redirect(existing ? "/dashboard" : "/dashboard/brands?setup=1");
}

export default async function OnboardingPage({searchParams}:{searchParams:Promise<{error?:string}>}) {
  const supabase = await createClient();
  const {data} = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=%2Fdashboard%2Fonboarding");
  const current = data.user.user_metadata.arstar_onboarding_segment;
  const existing = (await listMyWorkspacesAndBrands()).some(workspace => workspace.brands.length > 0);
  const {error} = await searchParams;
  return <section className="bm-oh-panel mx-auto my-6 max-w-lg p-4">
    <h1 className="text-xl font-bold">Who are you managing?</h1>
    <form action={chooseSegment} className="mt-3 space-y-3">
      <fieldset className="space-y-2"><legend className="sr-only">Account use</legend>
        <label className="block text-sm"><input type="radio" required name="segment" value="personal" defaultChecked={current==="personal"}/> My personal brand</label>
        <label className="block text-sm"><input type="radio" required name="segment" value="business" defaultChecked={current==="business"}/> A business or client brand</label>
      </fieldset>
      {error && <p role="alert" className="text-sm">Your choice could not be saved. Please try again.</p>}
      <button className="rounded bg-[#0F52BA] px-3 py-2 text-sm font-semibold text-white">Continue</button>
    </form>
    <Link href={existing ? "/dashboard/brands" : "/dashboard/brands?setup=1"} className="mt-3 inline-block text-sm underline">Skip to brands</Link>
  </section>;
}
