import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import SupportPortal from "./ticket-inbox";

export const metadata = {
  title: "ARSTARCOM Support | Help with Your Account",
  description: "Get help with ARSTARCOM account access, social connections, drafts, scheduling and publishing.",
};
export const dynamic = "force-dynamic";

const topics = [
  { heading: "Social account connection", body: "Reconnect expired channels through the official provider authorization flow inside ARSTARCOM." },
  { heading: "Publishing failed", body: "Inspect destination status in Content Library before retrying unconfirmed provider posts." },
  { heading: "Scheduling a post", body: "Confirm the brand, connected destination, and local Kampala or UTC schedule time." },
  { heading: "ARSTARCOM AI plugin", body: "Authorize remote MCP connections via OAuth; publish permissions require explicit confirmation." },
];

export default async function SupportPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const workspaces = user
    ? (await listMyWorkspacesAndBrands().catch(() => [])).map((w) => ({ id: w.id, name: w.name }))
    : [];

  return (
    <SiteShell information>
      <div className="bm-public-support min-h-screen bg-white px-5 py-10 text-slate-900 sm:px-8">
        <div className="mx-auto max-w-4xl">
          <section className="mt-14">
            <p className="text-sm font-bold uppercase tracking-widest text-[#0F52BA]">Support centre</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight">How can we help?</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
              Find help for ARSTARCOM accounts, social channels, publishing, or open a support ticket below.
            </p>
          </section>
          <section aria-label="Common help topics" className="mt-10 grid gap-4 md:grid-cols-2">
            {topics.map((item) => (
              <article key={item.heading} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-[#0F52BA]">{item.heading}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.body}</p>
              </article>
            ))}
          </section>
          <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-2xl font-bold text-[#0F52BA]">Contact ARSTARCOM support</h2>
            <p className="mt-2 mb-5 text-sm leading-6 text-slate-600">
              Tickets are logged privately for review. Never include passwords, API keys, or OAuth tokens.
            </p>
            {user ? (
              <SupportPortal workspaces={workspaces} />
            ) : (
              <div className="rounded-xl bg-slate-50 p-6 text-sm">
                <p className="mb-4 text-slate-700">Sign in to create or view tickets linked to your ARSTARCOM account.</p>
                <Link
                  href="/login?next=%2Fsupport"
                  className="inline-flex min-h-10 items-center rounded-xl bg-[#0F52BA] px-5 py-2.5 font-semibold text-white"
                >
                  Sign in to request support
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </SiteShell>
  );
}
