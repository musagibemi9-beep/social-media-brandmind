"use client";

import { useEffect } from "react";

export default function PlanStudioError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[BrandMind Plan Studio] Rendering failed", error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f3f5fa] px-5 py-12 text-[#18233b]">
      <section role="alert" className="w-full max-w-xl rounded-2xl border border-[#d9e1f0] bg-white p-8 shadow-xl shadow-[#18233b]/10">
        <span className="inline-flex rounded-lg bg-[#fff1e9] px-3 py-1 text-xs font-bold text-[#a34a17]">Plan Studio error</span>
        <h1 className="mt-4 text-2xl font-extrabold text-[#18233b]">The planning workspace stopped unexpectedly</h1>
        <p className="mt-3 text-sm leading-6 text-[#4b5b76]">Your saved plans have not been intentionally deleted. Try reloading this workspace. If it fails again, please report the error details below so we can identify the exact cause.</p>
        <div className="mt-5 rounded-xl border border-[#d9e1f0] bg-[#f4f6fb] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4b5b76]">Technical details</p>
          <p className="mt-2 break-words font-mono text-sm text-[#18233b]">{error.message || "Unknown browser error"}</p>
          {error.digest && <p className="mt-2 break-all font-mono text-xs text-[#4b5b76]">Reference: {error.digest}</p>}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="rounded-xl bg-[#3157d5] px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#2444af] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3157d5]">Try again</button>
          <a href="/dashboard" className="rounded-xl border border-[#cbd5e6] bg-white px-5 py-3 text-sm font-bold text-[#18233b] transition hover:bg-[#edf1fa]">Back to BrandMind</a>
        </div>
      </section>
    </main>
  );
}
