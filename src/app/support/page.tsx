import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import SupportRequestForm from "./request-form";

export const metadata = {
  title: "BrandMind Support | Help with Your Account",
  description: "Get help with BrandMind account access, social connections, drafts, scheduling and publishing.",
};
export const dynamic = "force-dynamic";

const topics = [
  { heading:"Social account connection",body:"If a network has expired permissions, reconnect that account in BrandMind. Reconnect through the official provider authorization screen, not by pasting tokens into a chat." },
  { heading:"Publishing failed",body:"Open your Content Library and check the destination status first. If a network may have received your post, do not retry until you have verified the outcome to avoid duplicates." },
  { heading:"Scheduling a post",body:"Confirm the brand, connected destination, content and local time. Review the calendar after saving. A scheduled post is not the same as a published post." },
  { heading:"BrandMind AI plugin",body:"Connect your BrandMind account through the supported OAuth flow. Reading a calendar doesn't automatically grant permission to publish; permissions may need separate authorization." },
];

export default async function SupportPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return <main className="min-h-screen bg-[#F7F9FC] px-5 py-10 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-4xl">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="text-xl font-extrabold tracking-tight text-[#1B3764]">BrandMind<span className="text-[#F39530]">.</span></Link>
        <Link href="/login" className="text-sm font-medium text-[#1B3764] hover:underline">Sign in</Link>
      </header>
      <section className="mt-14">
        <p className="text-sm font-bold uppercase tracking-widest text-[#1B3764]">Support centre</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">How can we help?</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">Find guidance for BrandMind accounts, connected social platforms, publishing, and the AI plugin. If you still need help, send a request from your BrandMind account.</p>
      </section>
      <section aria-label="Common help topics" className="mt-10 grid gap-4 md:grid-cols-2">
        {topics.map(item=><article key={item.heading} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#1B3764]">{item.heading}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{item.body}</p>
        </article>)}
      </section>
      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h2 className="text-2xl font-bold text-[#1B3764]">Contact BrandMind support</h2>
        <p className="mt-2 mb-5 text-sm leading-6 text-slate-600">Support requests are recorded privately for review. We use the email on your BrandMind account to respond where available. Please do not include sensitive passwords or tokens.</p>
        {user ? <SupportRequestForm/> : <div className="rounded-xl bg-slate-50 p-6 text-sm">
          <p className="mb-4 text-slate-700">Sign in to create a support ticket linked to your BrandMind account.</p>
          <Link href="/login?next=%2Fsupport" className="inline-flex rounded-xl bg-[#1B3764] px-5 py-3 font-semibold text-white">Sign in to request support</Link>
        </div>}
      </section>
      <footer className="mt-12 flex flex-wrap gap-6 border-t border-slate-200 pt-6 text-sm text-slate-500">
        <Link href="/" className="hover:text-slate-900">BrandMind</Link>
        <Link href="/privacy" className="hover:text-slate-900">Privacy Policy</Link>
        <Link href="/terms" className="hover:text-slate-900">Terms of Service</Link>
      </footer>
    </div>
  </main>;
}
