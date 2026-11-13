"use client";
import Link from "next/link";
export default function VisibilityError({reset}:{error:Error & {digest?:string};reset:()=>void}){
  return <main className="min-h-[calc(100vh-4.25rem)] bg-[#102338] px-5 py-12 text-white">
    <section className="mx-auto max-w-3xl rounded-2xl border border-[#496782] border-l-[6px] border-l-[#F39530] bg-[#183854] p-8">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-[#F4BC78]">Publishing verification unavailable</p>
      <h1 className="mt-3 text-3xl font-bold">Your posting records are unaffected.</h1>
      <p className="mt-4 text-sm leading-7 text-[#E0EBF5]">This verification request could not complete. Do not republish a post just because a visibility check is temporarily unavailable.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <button type="button" onClick={()=>reset()} className="rounded-xl bg-[#F39530] px-5 py-3 text-sm font-bold text-[#102338]">Retry verification page</button>
        <Link href="/dashboard/analytics" className="rounded-xl border border-[#89A9C6] px-5 py-3 text-sm font-bold text-white">Analytics overview</Link>
      </div>
    </section>
  </main>;
}