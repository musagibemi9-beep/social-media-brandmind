import Link from 'next/link'
import AppIcon from '@/components/app-icon'
import AuthArtwork from '@/components/marketing/auth-artwork'
import styles from '../home.module.css'
import { login,sendEmailSignInLink,sendPhoneCode } from './actions'
import GoogleSignIn from '@/components/marketing/google-sign-in'

type LoginPageProps = {
  searchParams: Promise<{ error?: string; message?: string; next?: string }>
}

function BrandMark() {
  return <Link href="/" className={styles.brand}>ARSTARCOM</Link>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  return (
    <main className="relative min-h-screen bg-white text-[#122d54] auth-clean arstar-auth-layout">
      <div className="arstar-auth-story">
        <Link href="/" className={styles.brand}>ARSTARCOM</Link>
        <div className="arstar-auth-message">
          <h1>Good to have you back</h1>
          <p className="arstar-auth-lede">Create, manage and grow from one place.</p>
          <AuthArtwork src="/marketing/auth-team.jpg" alt="A team celebrating shared success"/>
        </div>
        
      </div>
      <div className="arstar-auth-form">
        <div className="w-full max-w-md">
          <div className="mb-6 lg:hidden"><BrandMark /></div>
          <Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-[#0f52ba] hover:underline" aria-label="Return to ARSTARCOM home"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m3 10 9-7 9 7v10h-6v-7H9v7H3z" strokeLinejoin="round"/></svg> Home</Link><div className="arstar-auth-fields">
            <div className="mb-5"><h2 className="text-3xl font-bold tracking-tight text-slate-950">Sign in to ARSTARCOM</h2></div>
            {params.message === 'use-signin'&&<p role="status" className="mb-5 rounded-md border p-3 text-sm">You already have an account. Please sign in.</p>}
            {params.message === 'signup-check'&&<p role="status" className="mb-5 rounded-md border p-3 text-sm">If your account already exists, sign in. Otherwise, check your email to complete registration.</p>}
            {params.message === 'check-email' && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Account created. Confirm your email, then sign in.</div>}
            {params.error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{params.error}</div>}
            <form action={login} className="space-y-5">
              <input type="hidden" name="next" value={params.next ?? ''} />
              <div><label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">Email address</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0F52BA] focus:bg-white focus:ring-4 focus:ring-[#0F52BA]/10" /></div>
              <div><label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0F52BA] focus:bg-white focus:ring-4 focus:ring-[#0F52BA]/10" /></div>
              <button data-save-time type="submit" className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F52BA] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[0_10px_30px_rgba(27,55,100,0.20)] transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-[#D4A63A]/20">Sign in <AppIcon name="arrow-right" size={15}/></button>
            </form>
            <div className="mt-5">
              <GoogleSignIn next={params.next??""}/>
              
            </div>
            <details className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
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
          <p className="mt-6 text-center text-sm text-[#0f52ba] hover:underline"><Link href="/" className="inline-flex items-center gap-1.5"><AppIcon name="arrow-left" size={14}/> Back to ARSTARCOM website</Link></p>
        </div>
      </div>
    </main>
  )
}
