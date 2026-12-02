import Link from 'next/link'
import AuthArtwork from '@/components/marketing/auth-artwork'
import styles from '../home.module.css'
import { signup } from '@/app/login/actions'
import GoogleSignIn from '@/components/marketing/google-sign-in'

type SignupPageProps = { searchParams: Promise<{ error?: string }> }

const fieldClass = "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams
  return (
    <main className="auth-clean arstar-auth-layout relative min-h-screen bg-white text-[#122d54]">
      <div className="arstar-auth-story">
        <Link href="/" className={styles.brand}>ARSTARCOM</Link>
        <div className="arstar-auth-message">
          <h1>Glad to have you on board</h1>
          <p className="arstar-auth-lede">Reach more people. Grow your brand.</p>
          <AuthArtwork src="/marketing/auth-growth.jpg" alt="An upward staircase arrow representing growth"/>
        </div>
        
      </div>
      <div className="arstar-auth-form"><div className="w-full max-w-md">
        <div className="mb-6 lg:hidden"><Link href="/" className={styles.brand}>ARSTARCOM</Link></div>
        <Link href="/" className="mb-5 text-sm font-medium text-[#6500D4] hover:underline">Home</Link>
        
        <h1 className="mb-4 text-3xl font-bold tracking-tight text-slate-900">Create your account</h1><p className="mb-5 text-sm text-slate-600">Start free. No credit card needed.</p>
        {params.error && <div role="alert" className="mb-5 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{params.error}</div>}
        <form action={signup} className="space-y-4">
          <div><label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={fieldClass}/></div>
          <div><label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label><input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" className={fieldClass}/></div>
          <div><label htmlFor="confirmation" className="mb-1.5 block text-sm font-medium">Confirm password</label><input id="confirmation" name="confirmation" type="password" required minLength={8} autoComplete="new-password" placeholder="Enter your password again" className={fieldClass}/></div>
          <button type="submit" className="w-full rounded-md bg-[#6500D4] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5200AA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6500D4]">Start Free</button>
        </form>
        <div className="my-5 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-slate-200"/>or<span className="h-px flex-1 bg-slate-200"/></div>
        <GoogleSignIn signup/>
        <p className="mt-6 text-center text-sm text-slate-600">Already have an account? <Link href="/login" className="font-semibold text-[#6500D4] hover:underline">Sign in</Link></p>
        <nav aria-label="Legal" className="mt-8 flex justify-center gap-4 text-xs text-slate-500"><Link href="/privacy" className="hover:underline">Privacy</Link><Link href="/terms" className="hover:underline">Terms</Link></nav>
      </div></div>
    </main>
  )
}
