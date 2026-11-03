import Link from "next/link";
import RecurringCampaignManager from "./recurring-campaign-manager";

export default function RecurringCampaignsPage(){
  return <main className="min-h-screen bg-[#0b0d15] px-4 py-7 text-white sm:px-7">
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-300">Automation · Draft planning</p>
          <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Recurring campaigns</h1>
          <p className="mt-2 text-sm leading-6 text-white/55">Save, pause, resume or cancel recurring draft plans. Dates are not queued to social networks.</p>
        </div>
        <Link href="/dashboard/calendar" className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white/80">Calendar</Link>
      </header>
      <RecurringCampaignManager/>
    </div>
  </main>;
}
