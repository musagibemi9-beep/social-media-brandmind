import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";
import { createClient } from "@/lib/supabase/server";
import SupportRequestForm from "./request-form";

export const metadata = {
  title: "ARSTARCOM Support | Help with Your Account",
  description: "Get help with ARSTARCOM account access, social connections, drafts, scheduling and publishing.",
};
export const dynamic = "force-dynamic";

const topics = [
  { heading:"Social account connection",body:"If a network has expired permissions, reconnect that account in ARSTARCOM. Reconnect through the official provider authorization screen, not by pasting tokens into a chat." },
  { heading:"Publishing failed",body:"Open your Content Library and check the destination status first. If a network may have received your post, do not retry until you have verified the outcome to avoid duplicates." },
  { heading:"Scheduling a post",body:"Confirm the brand, connected destination, content and local time. Review the calendar after saving. A scheduled post is not the same as a published post." },
  { heading:"ARSTARCOM AI plugin",body:"Connect your ARSTARCOM account through the supported OAuth flow. Reading a calendar doesn't automatically grant permission to publish; permissions may need separate authorization." },
];

export default async function SupportPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return <SiteShell information><div className="bm-public-support min-h-screen bg-white px-5 py-10 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-4xl">
      
      <section className="mt-14">
        <p className="text-sm font-bold uppercase tracking-widest text-[#0F52BA]">Support centre</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">How can we help?</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">Find guidance for ARSTARCOM accounts, connected social platforms, publishing, and the AI plugin. If you still need help, send a request from your ARSTARCOM account.</p>
      </section>
      <section aria-label="Common help topics" className="mt-10 grid gap-4 md:grid-cols-2">
        {topics.map(item=><article key={item.heading} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#0F52BA]">{item.heading}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{item.body}</p>
        </article>)}
      </section>
      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h2 className="text-2xl font-bold text-[#0F52BA]">Contact ARSTARCOM support</h2>
        <p className="mt-2 mb-5 text-sm leading-6 text-slate-600">Support requests are recorded privately for review. We use the email on your ARSTARCOM account to respond where available. Please do not include sensitive passwords or tokens.</p>
        {user ? <SupportRequestForm/> : <div className="rounded-xl bg-slate-50 p-6 text-sm">
          <p className="mb-4 text-slate-700">Sign in to create a support ticket linked to your ARSTARCOM account.</p>
          <Link href="/login?next=%2Fsupport" className="inline-flex rounded-xl bg-[#0F52BA] px-5 py-3 font-semibold text-white">Sign in to request support</Link>
        </div>}
      </section>
      
    </div>
  </div></SiteShell>;
}
