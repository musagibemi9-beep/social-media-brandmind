import Link from 'next/link'
import { signup, loginWithGoogle } from '@/app/login/actions'

type SignupPageProps = { searchParams: Promise<{ error?: string }> }

const fieldClass = "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-[#1B3764]" aria-label="BrandMind home">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-[#1B3764]">
            <svg viewBox="0 0 40 40" className="h-7 w-7" aria-hidden="true"><path d="M9 6h13c9 0 14 5 14 12 0 5-3 9-8 11l6 5H22l-7-7V17h8c3 0 5-1 5-4s-2-4-5-4h-6v22H9z" fill="white"/><path d="M8 29l8-8 6 6-7 7c-3 2-6 0-7-2z" fill="#F39530"/></svg>
          </span>BrandMind
        </Link>
        <Link href="/" className="text-sm text-slate-600 hover:text-blue-700">Home</Link>
      </header>
      <section className="mx-auto w-full max-w-[420px] px-6 pb-12 pt-8 sm:pt-14">
        <h1 className="mb-7 text-2xl font-semibold tracking-tight text-slate-900">Create your account</h1>
        {params.error && <div role="alert" className="mb-5 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{params.error}</div>}
        <form action={signup} className="space-y-4">
          <div><label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={fieldClass}/></div>
          <div><label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label><input id="password" name="password" type="password" required minLength={6} autoComplete="new-password" placeholder="At least 6 characters" className={fieldClass}/></div>
          <div><label htmlFor="confirmation" className="mb-1.5 block text-sm font-medium">Confirm password</label><input id="confirmation" name="confirmation" type="password" required minLength={6} autoComplete="new-password" placeholder="Enter your password again" className={fieldClass}/></div>
          <button type="submit" className="w-full rounded-md bg-[#3157D5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#2446B4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Create account</button>
        </form>
        <div className="my-5 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-slate-200"/>or<span className="h-px flex-1 bg-slate-200"/></div>
        <form action={loginWithGoogle}>
          <button type="submit" className="flex w-full items-center justify-center gap-3 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.9-.4-4.3H24v8.2h11a9.4 9.4 0 0 1-4.1 6.2l6.6 5.1c3.9-3.6 6.1-8.9 6.1-15.2z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.3l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4L5.8 33.4A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 28.1a12 12 0 0 1 0-8.2L5.8 14.6a20 20 0 0 0 0 18.8z"/><path fill="#EA4335" d="M24 11.5c3 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.8 14.6l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"/></svg>
            Sign up with Google
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">Already have an account? <Link href="/login" className="font-semibold text-blue-700 hover:underline">Sign in</Link></p>
        <nav aria-label="Legal" className="mt-8 flex justify-center gap-4 text-xs text-slate-500"><Link href="/privacy" className="hover:underline">Privacy</Link><Link href="/terms" className="hover:underline">Terms</Link></nav>
      </section>
    </main>
  )
}
