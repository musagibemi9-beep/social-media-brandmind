import Link from "next/link";

function BrandMark() {
  return <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#3157D5] shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.20)]"><svg viewBox="0 0 40 40" aria-hidden="true" className="h-7 w-7"><path d="M9 6h13c9 0 14 5 14 12 0 5-3 9-8 11l6 5H22l-7-7V17h8c3 0 5-1 5-4s-2-4-5-4h-6v22H9z" fill="white"/><path d="M8 29l8-8 6 6-7 7c-3 2-6 0-7-2z" fill="#14B8A6"/></svg></div><span className="text-xl font-extrabold tracking-tight text-slate-950">Brand<span className="text-[#3157D5]">Mind</span></span></div>
}

const features = [
  { number: "01", title: "Create with context", description: "Keep your brand voice, approved knowledge and content in one place." },
  { number: "02", title: "Plan and publish", description: "Build your schedule from the calendar and manage every destination." },
  { number: "03", title: "Learn what works", description: "Connect content performance with campaign links and website results as integrations become available." },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#FFFFFF] text-slate-950">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
        <Link href="/" aria-label="BrandMind home"><BrandMark /></Link>
        <nav className="flex items-center gap-2 sm:gap-4">
          <Link href="/dashboard/ideas" className="hidden rounded-xl border border-[#3157D5]/20 px-4 py-2.5 text-sm font-bold text-[#3157D5] transition hover:bg-[#3157D5]/5 sm:inline-flex">Open Plan Studio ↗</Link>
          <Link href="/login" className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-950">Sign in</Link>
          <Link href="/signup" className="rounded-xl bg-[#3157D5] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.20)] transition hover:-translate-y-0.5 hover:bg-[#1D2939]">Get started <span aria-hidden="true">→</span></Link>
        </nav>
      </header>

      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_10%_20%,rgba(243,149,48,.15),transparent_30%),radial-gradient(ellipse_at_90%_10%,rgba(27,55,100,.15),transparent_35%)]"/>
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:px-10 lg:pb-28 lg:pt-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#3157D5]/20 bg-white/80 px-3.5 py-2 text-xs font-bold text-[#3157D5] shadow-sm"><span className="h-2 w-2 rounded-full bg-[#14B8A6]"/> Social media, brought together</div>
            <h1 className="mt-7 max-w-3xl text-5xl font-extrabold leading-[1.04] tracking-[-0.055em] sm:text-6xl xl:text-7xl">Create better. <span className="bg-gradient-to-r from-[#3157D5] via-[#466BE0] to-[#14B8A6] bg-clip-text text-transparent">Publish smarter.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-slate-600 sm:text-lg">A simpler way to manage your brands, plan social content, publish across channels and understand what moves your audience.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex h-13 items-center justify-center rounded-xl bg-[#3157D5] px-6 text-sm font-bold text-white shadow-xl shadow-[0_10px_30px_rgba(27,55,100,0.20)] transition hover:-translate-y-0.5">Start for free <span className="ml-2" aria-hidden="true">→</span></Link>
              <Link href="/dashboard/ideas" className="inline-flex h-13 items-center justify-center rounded-xl border border-[#3157D5]/25 bg-white px-6 text-sm font-bold text-[#3157D5] transition hover:bg-[#3157D5]/5">✳ Open Plan Studio</Link>
              <Link href="/login" className="inline-flex h-13 items-center justify-center rounded-xl border border-slate-200 bg-white px-6 text-sm font-bold text-slate-800 transition hover:border-[#3157D5]/25 hover:bg-[#3157D5]/5">I already have an account</Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-500"><span>✓ Brand-aware content</span><span>✓ Calendar scheduling</span><span>✓ One workspace</span></div>
          </div>

          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute -inset-5 rounded-[36px] bg-[#EEF2FF] blur-2xl"/>
            <div className="relative overflow-hidden rounded-[28px] border border-white bg-white p-4 shadow-[0_30px_100px_rgba(30,64,175,.18)] sm:p-5">
              <div className="bm-public-dashboard-preview rounded-[22px] p-5 text-white sm:p-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-5"><div><p className="text-xs font-semibold text-[#14B8A6]">BRANDMIND WORKSPACE</p><h2 className="mt-1 text-lg font-bold">Your growth, at a glance</h2></div><div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold">Overview</div></div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  {[["Content calendar","Plan your week","◷"],["Brand Brain","Stay on-brand","✦"],["Publishing","Track every post","↗"],["Insights","Learn and improve","◒"]].map(([title,subtitle,icon])=><div key={title} className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF2FF] text-lg">{icon}</div><p className="mt-4 text-sm font-bold">{title}</p><p className="mt-1 text-xs text-white/60">{subtitle}</p></div>)}
                </div>
                <div className="mt-3 rounded-2xl border border-[#14B8A6]/20 bg-[#14B8A6]/10 p-4"><div className="flex items-center gap-2 text-xs font-bold text-[#14B8A6]"><span className="h-2 w-2 rounded-full bg-[#14B8A6]"/> YOUR NEXT STEP</div><p className="mt-2 text-sm font-semibold">Create a post or schedule it from your calendar.</p></div>
              </div>
              <p className="px-2 pb-1 pt-4 text-center text-xs text-slate-400">One clear workflow from idea to publishing.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <div className="max-w-2xl"><p className="text-xs font-extrabold uppercase tracking-[.2em] text-[#3157D5]">Built for real work</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Less switching. More meaningful growth.</h2><p className="mt-4 leading-7 text-slate-600">BrandMind brings brand context, content planning and performance learning into one focused workspace.</p></div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">{features.map((feature)=><article key={feature.number} className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-[#3157D5]/25 hover:shadow-xl hover:shadow-[0_10px_30px_rgba(27,55,100,0.05)]"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3157D5] text-xs font-extrabold text-white shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.15)]">{feature.number}</span><h3 className="mt-5 text-lg font-bold">{feature.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{feature.description}</p></article>)}</div>
        </div>
      </section>
      <footer className="border-t border-slate-200 bg-[#FFFFFF]"><div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10"><p>© {new Date().getFullYear()} BrandMind. Built for clearer social growth.</p><div className="flex gap-5"><Link href="/privacy" className="hover:text-[#3157D5]">Privacy</Link><Link href="/terms" className="hover:text-[#3157D5]">Terms</Link><Link href="/login" className="hover:text-[#3157D5]">Sign in</Link></div></div></footer>
    </main>
  );
}
