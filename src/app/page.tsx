import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-white text-zinc-950">
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-0 bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.12),transparent_38%),radial-gradient(circle_at_bottom_left,rgba(59,130,246,0.08),transparent_34%)]" />
        <nav className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-8">
          <Link href="/" className="text-2xl font-bold tracking-tight">
            BrandMind<span className="text-blue-600">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/login" className="rounded-lg px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100">
              Sign in
            </Link>
            <Link href="/signup" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
              Get started
            </Link>
          </div>
        </nav>

        <div className="relative z-10 mx-auto grid max-w-7xl gap-14 px-6 pb-24 pt-16 lg:grid-cols-2 lg:items-center lg:px-8 lg:pb-32 lg:pt-24">
          <div>
            <div className="mb-6 inline-flex rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-700">
              Your brands. Your intelligence. One system.
            </div>
            <h1 className="max-w-3xl text-5xl font-bold tracking-tight sm:text-6xl lg:text-7xl">
              Manage your social media with a <span className="text-blue-600">brand-aware</span> system.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-600 sm:text-xl">
              BrandMind brings your brand strategy, identity, knowledge, content and social media workflow into one organized workspace.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex h-12 items-center justify-center rounded-xl bg-blue-600 px-6 text-base font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700">
                Start building your brand system
              </Link>
              <Link href="/login" className="inline-flex h-12 items-center justify-center rounded-xl border border-zinc-200 bg-white px-6 text-base font-semibold text-zinc-900 hover:bg-zinc-50">
                Sign in
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xl shadow-zinc-900/10">
            <div className="rounded-2xl bg-zinc-950 p-5 text-white">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-sm text-zinc-400">BrandMind</p>
                  <p className="font-semibold">Brand workspace</p>
                </div>
                <div className="rounded-lg bg-white/10 px-3 py-1 text-xs text-zinc-300">Live system</div>
              </div>
              <div className="grid gap-3 py-5 sm:grid-cols-2">
                {[
                  ["Brand Brain", "Strategy & knowledge"],
                  ["Content Studio", "Create & adapt content"],
                  ["Calendar", "Plan your publishing"],
                  ["Analytics", "Understand performance"],
                ].map(([title, description]) => (
                  <div key={title} className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="font-semibold">{title}</p>
                    <p className="mt-1 text-sm text-zinc-400">{description}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-blue-600 p-4">
                <p className="text-sm font-semibold text-blue-100">Brand intelligence</p>
                <p className="mt-1 text-lg font-semibold">Keep every piece of content grounded in your approved brand knowledge.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-100 bg-zinc-50">
        <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-wider text-blue-600">Built around your brand</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">From brand knowledge to social publishing.</h2>
            <p className="mt-4 text-lg leading-8 text-zinc-600">BrandMind is being built as an operating system for modern brand communication—not just another caption generator.</p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              ["01", "Know your brand", "Keep your mission, audience, positioning, voice, identity and approved knowledge organized."],
              ["02", "Create with context", "Generate and adapt content using the brand foundation instead of starting from a blank prompt."],
              ["03", "Publish and learn", "Plan campaigns, manage destinations, publish consistently and use analytics to improve."],
            ].map(([number, title, description]) => (
              <div key={number} className="rounded-2xl border border-zinc-200 bg-white p-7">
                <span className="text-sm font-bold text-blue-600">{number}</span>
                <h3 className="mt-4 text-xl font-bold">{title}</h3>
                <p className="mt-3 leading-7 text-zinc-600">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-8 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p>© {new Date().getFullYear()} BrandMind. All rights reserved.</p>
          <div className="flex flex-wrap gap-5">
            <Link href="/login" className="hover:text-zinc-900">Sign in</Link>
            <Link href="/signup" className="hover:text-zinc-900">Get started</Link>
            <Link href="/terms" className="hover:text-zinc-900">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-zinc-900">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
