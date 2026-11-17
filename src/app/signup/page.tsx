import Link from 'next/link'
import {PostingDemo} from '@/components/marketing/social-story'
import { signup,loginWithGoogle } from '@/app/login/actions'

type SignupPageProps = { searchParams: Promise<{ error?: string }> }

function BrandMark() {
  return <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1B3764] shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.25)]"><svg viewBox="0 0 40 40" aria-hidden="true" className="h-8 w-8"><path d="M9 6h13c9 0 14 5 14 12 0 5-3 9-8 11l6 5H22l-7-7V17h8c3 0 5-1 5-4s-2-4-5-4h-6v22H9z" fill="white"/><path d="M8 29l8-8 6 6-7 7c-3 2-6 0-7-2z" fill="#F39530"/></svg></div><div><p className="text-xl font-extrabold tracking-tight text-slate-950">Brand<span className="text-[#1B3764]">Mind</span></p><p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">Social growth, simplified</p></div></div>
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams
  return (
    <main className="bm-signup-story bm-auth-experience bm-auth-page min-h-screen text-slate-900 lg:grid lg:grid-cols-[1.05fr_.95fr]">
      <section className="bm-auth-story relative hidden min-h-screen overflow-hidden bg-[#1B3764] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="bm-auth-depth" aria-hidden="true"/>
        <div className="relative z-10 bm-auth-brand"><BrandMark/></div>
        <div className="relative z-10 bm-auth-demo-story"><p className="bm-auth-story-kicker">GET YOUR TIME BACK</p><h1>Post once. <span>Do more.</span></h1><p>Move from repeated uploads to one connected workflow.</p><PostingDemo/></div><p className="relative z-10 text-xs text-white/60">Try the sample or focus Create account to see the difference.</p>
      </section>
      <section className="bm-auth-entry flex min-h-screen items-center justify-center px-5 py-10 sm:px-8"><div className="w-full max-w-md"><div className="mb-10 lg:hidden"><BrandMark/></div>
        <Link href="/" className="bm-auth-home-link" aria-label="Return to BrandMind home"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m3 10 9-7 9 7v10h-6v-7H9v7H3z" strokeLinejoin="round"/></svg> Home</Link><div className="bm-auth-card rounded-[28px] border border-slate-200/80 bg-white p-7 shadow-[0_24px_80px_rgba(28,55,120,.10)] sm:p-10">
          <div className="mb-8"><p className="bm-auth-form-eyebrow">GET STARTED</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Create your account</h2><p className="mt-3 text-sm leading-6 text-slate-500">Start creating, scheduling and managing your connected social media.</p></div>
          {params.error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{params.error}</div>}
          <form action={signup} className="space-y-5">
            <div><label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">Work email</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1B3764] focus:bg-white focus:ring-4 focus:ring-[#1B3764]/10"/></div>
            <div><label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">Password</label><input id="password" name="password" type="password" required minLength={6} autoComplete="new-password" placeholder="At least 6 characters" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1B3764] focus:bg-white focus:ring-4 focus:ring-[#1B3764]/10"/></div>
            <div><label htmlFor="confirmation" className="mb-2 block text-sm font-semibold text-slate-700">Confirm password</label><input id="confirmation" name="confirmation" type="password" required minLength={6} autoComplete="new-password" placeholder="Enter your password again" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1B3764] focus:bg-white focus:ring-4 focus:ring-[#1B3764]/10"/></div>
            <button data-save-time type="submit" className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B3764] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.20)] transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-[#F39530]/20">Create account <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span></button>
          </form><form action={loginWithGoogle} className="mt-4"><button type="submit" className="w-full rounded-xl border border-[#1B3764] px-4 py-3 text-sm font-bold text-[#1B3764]">Sign up with Google</button></form>
          <p className="mt-7 text-center text-sm text-slate-500">Already have an account? <Link href="/login" className="font-bold text-[#1B3764] hover:text-[#1B3764]">Sign in</Link></p>
        </div><p className="mt-6 text-center text-xs text-slate-400">Built for clear workflows and secure collaboration.</p><p className="bm-auth-back"><Link href="/">← Back to BrandMind website</Link></p>
      </div></section>
    </main>
  )
}
