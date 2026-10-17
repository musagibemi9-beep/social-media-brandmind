"use client";

import { useEffect, useMemo, useState } from "react";

type Cell = { id: number; x: number; y: number; r: number; hue: number; phase: number; speed: number; energy: number; kind: string };

const initialCells: Cell[] = Array.from({ length: 22 }, (_, i) => ({
  id: 28001 + i * 7,
  x: 7 + ((i * 37) % 86),
  y: 10 + ((i * 23) % 78),
  r: 11 + ((i * 7) % 15),
  hue: [174, 192, 258, 145, 322][i % 5],
  phase: i * 0.81,
  speed: 0.18 + (i % 5) * 0.07,
  energy: 28 + ((i * 13) % 68),
  kind: ["Drifter", "Forager", "Emitter", "Quiet cell"][i % 4],
}));

export default function MicroscopeExperience() {
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState(0);
  const [showTrails, setShowTrails] = useState(true);
  const [tick, setTick] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const cells = useMemo(() => initialCells, []);
  const focus = cells[selected] ?? cells[0];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(media.matches);
    const listener = () => setReduceMotion(media.matches);
    media.addEventListener?.("change", listener);
    return () => media.removeEventListener?.("change", listener);
  }, []);

  useEffect(() => {
    if (!playing || reduceMotion) return;
    const timer = window.setInterval(() => setTick((value) => value + speed), 80);
    return () => window.clearInterval(timer);
  }, [playing, speed, reduceMotion]);

  return (
    <main className="min-h-screen bg-[#061218] text-slate-100">
      <style jsx global>{`
        @keyframes bio-drift { 0%,100% { transform: translate(0,0) rotate(0deg) scale(1); } 30% { transform: translate(12px,-9px) rotate(7deg) scale(1.04); } 65% { transform: translate(-9px,11px) rotate(-5deg) scale(.97); } }
        @keyframes bio-pulse { 0%,100% { opacity:.65; transform:scale(.92); } 50% { opacity:1; transform:scale(1.08); } }
        @keyframes bio-current { from { transform:translateX(-10%); } to { transform:translateX(110%); } }
        .bio-cell { animation: bio-drift var(--duration) ease-in-out infinite; animation-delay: var(--delay); will-change: transform; }
        .bio-cell-core { animation: bio-pulse 4s ease-in-out infinite; animation-delay: var(--delay); }
        .bio-trail { animation: bio-current 18s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .bio-cell,.bio-cell-core,.bio-trail { animation:none!important; } }
      `}</style>
      <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-7 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-cyan-200/20 bg-cyan-300/10 text-xl">◉</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.28em] text-cyan-200/70">BrandMind · Private Lab</p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Digital Biosphere</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-200/15 bg-emerald-300/5 px-3 py-2 text-xs text-emerald-100/80">
            <span className="h-2 w-2 rounded-full bg-emerald-300" /> Calm observation mode
          </div>
        </header>

        <section className="grid gap-5 py-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="overflow-hidden rounded-[28px] border border-cyan-100/10 bg-[#081c24] shadow-[0_30px_100px_rgba(0,0,0,.3)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div>
                <p className="text-sm font-medium">Microscope view</p>
                <p className="mt-1 text-xs text-slate-400">A quiet, drifting micro-world</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400"><span className="h-2 w-2 rounded-full bg-cyan-200" /> Ambient motion</div>
            </div>
            <div className="relative h-[430px] overflow-hidden sm:h-[570px]" style={{ background: "radial-gradient(ellipse at 30% 30%, rgba(22,100,112,.28), transparent 40%), radial-gradient(ellipse at 78% 75%, rgba(64,44,108,.25), transparent 35%), linear-gradient(145deg,#06141b,#0a222b 55%,#07151e)" }}>
              <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(circle,rgba(174,238,239,.65) 1px,transparent 1.5px)", backgroundSize: "39px 43px" }} />
              <div className="bio-trail pointer-events-none absolute top-[22%] h-px w-1/3 bg-gradient-to-r from-transparent via-cyan-100/20 to-transparent" />
              <div className="bio-trail pointer-events-none absolute top-[71%] h-px w-1/4 bg-gradient-to-r from-transparent via-violet-100/20 to-transparent" style={{ animationDelay: "-9s" }} />
              {cells.map((cell, index) => {
                const dx = Math.sin((tick * 0.018 * cell.speed) + cell.phase) * 2.6;
                const dy = Math.cos((tick * 0.015 * cell.speed) + cell.phase) * 2.2;
                const active = selected === index;
                return (
                  <button key={cell.id} aria-label={`Inspect illustrative cell ${cell.id}`} onClick={() => setSelected(index)} className="bio-cell group absolute rounded-[44%_56%_61%_39%/43%_37%_63%_57%] outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-cyan-100" style={{ left: `calc(${cell.x + dx}% - ${cell.r}px)`, top: `calc(${cell.y + dy}% - ${cell.r}px)`, width: cell.r * 2, height: cell.r * 1.65, ["--duration" as string]: `${7 + cell.speed * 10}s`, ["--delay" as string]: `${-cell.phase}s`, background: `radial-gradient(ellipse at 32% 28%, hsla(${cell.hue},90%,88%,.94), hsla(${cell.hue},74%,60%,.46) 18%, hsla(${cell.hue},72%,38%,.22) 52%, hsla(${cell.hue},75%,25%,.1))`, border: `1px solid hsla(${cell.hue},90%,83%,${active ? .9 : .42})`, boxShadow: active ? `0 0 0 5px hsla(${cell.hue},90%,70%,.10), 0 0 32px hsla(${cell.hue},90%,60%,.42), inset 0 0 18px hsla(${cell.hue},90%,85%,.2)` : `0 0 16px hsla(${cell.hue},90%,60%,.17), inset 0 0 12px hsla(${cell.hue},90%,85%,.15)`, zIndex: active ? 10 : 2 }}>
                    <span className="bio-cell-core absolute left-[34%] top-[26%] h-[34%] w-[30%] rounded-full" style={{ background: `radial-gradient(circle at 30% 30%,hsla(${cell.hue},95%,95%,.9),hsla(${cell.hue},85%,70%,.3))`, boxShadow: `0 0 10px hsla(${cell.hue},90%,80%,.45)` }} />
                    {showTrails && <span className="pointer-events-none absolute -left-3 top-1/2 h-px w-3 bg-gradient-to-l from-white/25 to-transparent" />}
                  </button>
                );
              })}
              <div className="pointer-events-none absolute bottom-4 left-4 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] tracking-wide text-cyan-50/60 backdrop-blur">ILLUSTRATIVE MICRO-WORLD · NOT CONNECTED TO LIVE ORGANISMS YET</div>
              <div className="pointer-events-none absolute right-4 top-4 rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-xs text-white/60">Field of view · 240 μm (visual concept)</div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-black/10 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setPlaying(!playing)} className="rounded-xl bg-cyan-100 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-white">{playing ? "Ⅱ Pause" : "▶ Resume"}</button>
                <button onClick={() => setShowTrails(!showTrails)} className={`rounded-xl border px-3 py-2.5 text-sm ${showTrails ? "border-cyan-100/30 bg-cyan-100/10 text-cyan-50" : "border-white/10 text-slate-400"}`}>{showTrails ? "Trails on" : "Trails off"}</button>
                <button onClick={() => { setTick(0); setSelected(0); }} className="rounded-xl border border-white/10 px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5">Reset view</button>
              </div>
              <label className="flex items-center gap-3 text-xs text-slate-400">Motion speed
                <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))} className="rounded-lg border border-white/10 bg-[#10232c] px-2 py-2 text-slate-100 outline-none focus:ring-2 focus:ring-cyan-200/40"><option value={0.5}>Slow</option><option value={1}>Gentle</option><option value={1.7}>Faster</option></select>
              </label>
            </div>
          </div>

          <aside className="space-y-4">
            <section className="rounded-[24px] border border-white/10 bg-white/[.035] p-5">
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-cyan-100/60">Selected cell</p>
              <div className="mt-4 flex items-center gap-3">
                <div className="h-12 w-12 rounded-[42%_58%_56%_44%/45%_35%_65%_55%] border border-cyan-100/40" style={{ background: `radial-gradient(circle at 30% 25%,hsla(${focus.hue},90%,90%,.95),hsla(${focus.hue},75%,55%,.35) 35%,hsla(${focus.hue},75%,30%,.25))`, boxShadow: `0 0 24px hsla(${focus.hue},90%,65%,.2)` }} />
                <div><h2 className="font-semibold">Cell #{focus.id}</h2><p className="mt-1 text-xs text-slate-400">{focus.kind} · concept organism</p></div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/[.04] p-3"><p className="text-xs text-slate-500">Illustrative energy</p><p className="mt-1 text-xl font-semibold">{Math.max(0, Math.round(focus.energy + Math.sin(tick / 30 + focus.phase) * 4))}%</p></div>
                <div className="rounded-xl bg-white/[.04] p-3"><p className="text-xs text-slate-500">World time</p><p className="mt-1 text-xl font-semibold">{Math.floor(tick).toLocaleString()}</p></div>
              </div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-violet-300 transition-all" style={{ width: `${Math.max(0, Math.min(100, focus.energy + Math.sin(tick / 30 + focus.phase) * 4))}%` }} /></div>
              <p className="mt-4 text-sm leading-6 text-slate-300">A gentle drift through the fluid. This is a visual prototype; the cell's movement and energy are illustrative, not measurements from your existing simulation.</p>
            </section>
            <section className="rounded-[24px] border border-white/10 bg-white/[.035] p-5">
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-violet-100/60">A quiet moment</p>
              <h3 className="mt-2 text-lg font-semibold">Nothing to manage. Just observe.</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">Slow movement, soft light and optional trails. Pause the scene, lower the speed, or choose another cell to follow.</p>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-500"><span>Motion preference</span><span>{reduceMotion ? "Reduced motion enabled" : "Gentle ambient motion"}</span></div>
            </section>
            <section className="rounded-[24px] border border-amber-200/15 bg-amber-200/[.04] p-4">
              <p className="text-xs font-semibold uppercase tracking-[.16em] text-amber-100/70">Research status</p>
              <p className="mt-2 text-sm leading-6 text-amber-50/75">This is a private interface prototype. Connecting the real simulation, saving checkpoints and monitoring live events are separate next steps.</p>
            </section>
          </aside>
        </section>
        <footer className="border-t border-white/10 py-5 text-xs leading-5 text-slate-500">Private BrandMind experiment · Designed for calm observation · Does not change or control the original Digital Biosphere process.</footer>
      </div>
    </main>
  );
}
