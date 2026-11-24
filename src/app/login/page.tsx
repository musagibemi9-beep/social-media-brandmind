import Link from 'next/link'
import styles from '../home.module.css'
import { login,loginWithGoogle,sendEmailSignInLink,sendPhoneCode } from './actions'

type LoginPageProps = {
  searchParams: Promise<{ error?: string; message?: string; next?: string }>
}

function BrandMark() {
  return <Link href="/" className={styles.brand}>BrandMind<span>.</span></Link>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  return (
    <main className="relative min-h-screen bg-white text-[#122d54] lg:grid lg:grid-cols-[1.12fr_.88fr]">
      <section className="relative isolate hidden min-h-screen overflow-hidden bg-white px-10 py-10 lg:flex lg:flex-col lg:justify-between xl:px-16">
        <img src="/marketing/background.webp" alt="" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-60" />
        <div><BrandMark /></div>
        <div className="relative mx-auto w-full max-w-3xl">
          <p className={styles.welcome}>Welcome back</p>
          <h1 className="mb-6 text-[clamp(32px,3.6vw,58px)] leading-[1.08] font-bold tracking-tight text-[#122d54]">Reach more people.</h1>
          <img src="/marketing/hero.webp" alt="Professionals connecting with their audiences using a laptop and phone" width="1600" height="900" className="h-auto w-full" fetchPriority="high" decoding="async"/>
          <p className="mt-5 text-lg font-medium text-[#122d54]">Free all-in-one social media management.</p>
        </div>
        <p className="text-sm text-[#53647a]">No credit card needed.</p>
      </section>
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden"><BrandMark /></div>
          <Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-[#0f52ba] hover:underline" aria-label="Return to BrandMind home"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m3 10 9-7 9 7v10h-6v-7H9v7H3z" strokeLinejoin="round"/></svg> Home</Link><div className="rounded-[28px] border border-slate-200/80 bg-white p-7 shadow-[0_24px_80px_rgba(28,55,120,.10)] sm:p-10">
            <div className="mb-8"><p className={styles.welcome}>Welcome back</p><h2 className="text-3xl font-bold tracking-tight text-slate-950">Sign in to BrandMind</h2></div>
            {params.message === 'check-email' && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Account created. Confirm your email, then sign in.</div>}
            {params.error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{params.error}</div>}
            <form action={login} className="space-y-5">
              <input type="hidden" name="next" value={params.next ?? ''} />
              <div><label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0F52BA] focus:bg-white focus:ring-4 focus:ring-[#0F52BA]/10" /></div>
              <div><label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0F52BA] focus:bg-white focus:ring-4 focus:ring-[#0F52BA]/10" /></div>
              <button data-save-time type="submit" className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F52BA] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.20)] transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-[#D4A63A]/20">Sign in <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span></button>
            </form>
            <div className="mt-5">
              <form action={loginWithGoogle}>
                <input type="hidden" name="next" value={params.next??""}/>
                <button type="submit" className="w-full rounded-xl border border-[#0F52BA]/25 bg-[#F3F6FA] px-4 py-3 text-sm font-semibold text-[#0F52BA] transition hover:border-[#D4A63A]">
                  Continue with Google
                </button>
              </form>
              <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Google sign-in help</summary><p className="mt-1">Google sign-in requires an approved Supabase Auth setup.</p></details>
            </div>
            <details className="mt-4 rounded-xl border border-slate-200 bg-[#FBFCFE] p-4">
              <summary className="cursor-pointer text-sm font-semibold text-[#0F52BA]">Other sign-in methods</summary>
              <form action={sendEmailSignInLink} className="mt-4 space-y-3">
                <input type="hidden" name="next" value={params.next??""}/>
                <label className="block text-xs font-semibold text-slate-700">Email sign-in link
                  <input name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="mt-2 w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-900"/>
                </label>
                <button type="submit" className="w-full rounded-lg bg-[#0F52BA] p-3 text-xs font-bold text-white">Send email sign-in link</button>
              </form>
              <form action={sendPhoneCode} className="mt-5 space-y-3 border-t border-slate-200 pt-5">
                <label className="block text-xs font-semibold text-slate-700">Phone number with country code
                  <input name="phone" type="tel" required autoComplete="tel" placeholder="+256…" className="mt-2 w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-900"/>
                </label>
                <button type="submit" className="w-full rounded-lg border border-[#0F52BA] p-3 text-xs font-bold text-[#0F52BA]">Send phone security code</button>
                <p className="text-xs leading-5 text-slate-500">Requires a separately configured SMS provider. Phone verification is not active until that is enabled.</p>
              </form>
            </details>
            {params.message === 'signin-email'&&<p role="status" className="mt-4 rounded-lg bg-[#FFF8E8] p-3 text-sm text-[#0F52BA]">If that account is eligible, a sign-in link has been sent. Check your inbox.</p>}
            <div className="my-6 h-px bg-slate-200" />
            <p className="text-center text-sm text-slate-500">New here? <Link href="/signup" className="font-bold text-[#0F52BA] hover:text-[#0F52BA]">Create an account</Link></p>
          </div>
          <p className="mt-6 text-center text-sm text-[#0f52ba] hover:underline"><Link href="/">← Back to BrandMind website</Link></p>
        </div>
      </section>
    </main>
  )
}
