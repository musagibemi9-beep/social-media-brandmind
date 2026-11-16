import Link from 'next/link'
import { login,loginWithGoogle,sendEmailSignInLink,sendPhoneCode } from './actions'

type LoginPageProps = {
  searchParams: Promise<{ error?: string; message?: string; next?: string }>
}

function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1B3764] shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.25)]">
        <svg viewBox="0 0 40 40" aria-hidden="true" className="h-8 w-8">
          <path d="M9 6h13c9 0 14 5 14 12 0 5-3 9-8 11l6 5H22l-7-7V17h8c3 0 5-1 5-4s-2-4-5-4h-6v22H9z" fill="white" />
          <path d="M8 29l8-8 6 6-7 7c-3 2-6 0-7-2z" fill="#F39530" />
        </svg>
      </div>
      <div>
        <p className="text-xl font-extrabold tracking-tight text-slate-950">Brand<span className="text-[#1B3764]">Mind</span></p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">Social growth, simplified</p>
      </div>
    </div>
  )
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  return (
    <main className="bm-auth-experience bm-auth-page min-h-screen text-slate-900 lg:grid lg:grid-cols-[1.05fr_.95fr]">
      <section className="bm-auth-story relative hidden min-h-screen overflow-hidden bg-[#1B3764] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="bm-auth-depth" aria-hidden="true" />
        <div className="bm-auth-ring bm-auth-ring-one" aria-hidden="true" />
        <div className="bm-auth-ring bm-auth-ring-two" aria-hidden="true" />
        <div className="relative z-10 bm-auth-brand"><BrandMark /></div>
        <div className="relative z-10 max-w-xl py-16">
          
          <h1 className="text-5xl font-bold leading-[1.08] tracking-tight xl:text-6xl">Think bigger. <span>Publish smarter.</span></h1>
          
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[
              ['01', 'Create', ''],
              ['02', 'Schedule', ''],
              ['03', 'Analyze', ''],
            ].map(([number, title, description]) => <div key={number} className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur"><p className="text-xs font-bold text-[#F39530]">{number}</p><p className="mt-3 text-sm font-bold">{title}</p>{description ? <p className="mt-1 text-xs leading-5 text-white/55">{description}</p> : null}</div>)}
          </div>
        </div>
        
      </section>
      <section className="bm-auth-entry flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden"><BrandMark /></div>
          <div className="bm-auth-card rounded-[28px] border border-slate-200/80 bg-white p-7 shadow-[0_24px_80px_rgba(28,55,120,.10)] sm:p-10">
            <div className="mb-8"><p className="bm-auth-form-eyebrow">WELCOME BACK</p><h2 className="text-3xl font-bold tracking-tight text-slate-950">Sign in to BrandMind</h2><p className="bm-auth-form-description">Pick up where your ideas left off.</p></div>
            {params.message === 'check-email' && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Account created. Confirm your email, then sign in.</div>}
            {params.error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{params.error}</div>}
            <form action={login} className="space-y-5">
              <input type="hidden" name="next" value={params.next ?? ''} />
              <div><label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1B3764] focus:bg-white focus:ring-4 focus:ring-[#1B3764]/10" /></div>
              <div><label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1B3764] focus:bg-white focus:ring-4 focus:ring-[#1B3764]/10" /></div>
              <button type="submit" className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B3764] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.20)] transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-[#F39530]/20">Sign in <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span></button>
            </form>
            <div className="mt-5">
              <form action={loginWithGoogle}>
                <input type="hidden" name="next" value={params.next??""}/>
                <button type="submit" className="w-full rounded-xl border border-[#1B3764]/25 bg-[#F3F6FA] px-4 py-3 text-sm font-semibold text-[#1B3764] transition hover:border-[#F39530]">
                  Continue with Google
                </button>
              </form>
              <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Google sign-in help</summary><p className="mt-1">Google sign-in requires an approved Supabase Auth setup.</p></details>
            </div>
            <details className="mt-4 rounded-xl border border-slate-200 bg-[#FBFCFE] p-4">
              <summary className="cursor-pointer text-sm font-semibold text-[#1B3764]">Other sign-in methods</summary>
              <form action={sendEmailSignInLink} className="mt-4 space-y-3">
                <input type="hidden" name="next" value={params.next??""}/>
                <label className="block text-xs font-semibold text-slate-700">Email sign-in link
                  <input name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="mt-2 w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-900"/>
                </label>
                <button type="submit" className="w-full rounded-lg bg-[#1B3764] p-3 text-xs font-bold text-white">Send email sign-in link</button>
              </form>
              <form action={sendPhoneCode} className="mt-5 space-y-3 border-t border-slate-200 pt-5">
                <label className="block text-xs font-semibold text-slate-700">Phone number with country code
                  <input name="phone" type="tel" required autoComplete="tel" placeholder="+256…" className="mt-2 w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-900"/>
                </label>
                <button type="submit" className="w-full rounded-lg border border-[#1B3764] p-3 text-xs font-bold text-[#1B3764]">Send phone security code</button>
                <p className="text-xs leading-5 text-slate-500">Requires a separately configured SMS provider. Phone verification is not active until that is enabled.</p>
              </form>
            </details>
            {params.message === 'signin-email'&&<p role="status" className="mt-4 rounded-lg bg-[#FFF3E4] p-3 text-sm text-[#1B3764]">If that account is eligible, a sign-in link has been sent. Check your inbox.</p>}
            <div className="my-6 h-px bg-slate-200" />
            <p className="text-center text-sm text-slate-500">New here? <Link href="/signup" className="font-bold text-[#1B3764] hover:text-[#1B3764]">Create an account</Link></p>
          </div>
          <p className="bm-auth-back"><Link href="/">← Back to BrandMind website</Link></p>
        </div>
      </section>
    </main>
  )
}
