import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import MicroscopeExperience from "./MicroscopeExperience";

export const metadata = {
  title: "Digital Biosphere Lab | BrandMind",
  description: "A private, calm microscope experience inside BrandMind.",
};

export default async function PrivateBiospherePage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) redirect("/login?next=%2Fprivate-biosphere");

  // Fail closed: the owner must be explicitly configured in the deployment environment.
  const ownerEmail = process.env.BIOSPHERE_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || user.email?.trim().toLowerCase() !== ownerEmail) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#061218] p-6 text-slate-100">
        <section className="max-w-md rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-cyan-100/20 bg-cyan-100/10 text-2xl">◉</div>
          <h1 className="mt-5 text-2xl font-semibold">Private lab</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">This BrandMind experiment is restricted to its owner. Your account is signed in, but it is not on the lab allowlist.</p>
          <Link href="/" className="mt-6 inline-flex rounded-xl border border-white/10 px-4 py-2.5 text-sm hover:bg-white/5">Return to BrandMind</Link>
        </section>
      </main>
    );
  }

  return <MicroscopeExperience />;
}
