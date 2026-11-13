"use client";
import Link from "next/link";

export default function AnalyticsError({reset}:{error:Error & {digest?:string};reset:()=>void}){
  return <main className="bm-analytics min-h-[calc(100vh-4.25rem)] bg-[#EFF4F9] px-5 py-12 text-[#132B45]">
    <div className="mx-auto max-w-3xl rounded-[24px] border border-[#C7D9E7] border-l-[6px] border-l-[#B56516] bg-white p-7 shadow-[0_16px_50px_#16395813] sm:p-10">
      <p className="text-xs font-extrabold uppercase tracking-[.18em] text-[#A55E14]">Analytics service · Temporary issue</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Your workspace is still accessible.</h1>
      <p className="mt-4 max-w-xl text-sm leading-7 text-[#425D76]">
        This analytics request could not complete. Publishing records remain separate from provider metrics. Nothing has been published, deleted or retried.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <button type="button" onClick={()=>reset()} className="rounded-xl bg-[#1B3764] px-5 py-3 text-sm font-bold text-white hover:bg-[#102844] focus-visible:outline-4 focus-visible:outline-[#F39530]">Retry Analytics</button>
        <Link href="/dashboard" className="rounded-xl border border-[#99AEC2] px-5 py-3 text-sm font-bold text-[#1B3764] hover:bg-[#EEF5FA]">Dashboard</Link>
        <Link href="/dashboard/social-accounts" className="rounded-xl border border-[#99AEC2] px-5 py-3 text-sm font-bold text-[#1B3764] hover:bg-[#EEF5FA]">Connected accounts</Link>
      </div>
    </div>
  </main>;
}