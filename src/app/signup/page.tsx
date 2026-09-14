import Link from 'next/link'
import { signup } from '@/app/login/actions'

type SignupPageProps = {
  searchParams: Promise<{
    error?: string
  }>
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <section className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-gray-500">BrandMind</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Create your account</h1>
          <p className="mt-2 text-sm text-gray-600">
            Start building your brand intelligence workspace.
          </p>
        </div>

        {params.error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {params.error}
          </div>
        )}

        <form action={signup} className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-lg border px-3 py-2.5 outline-none focus:ring-2"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className="w-full rounded-lg border px-3 py-2.5 outline-none focus:ring-2"
            />
          </div>

          <div>
            <label htmlFor="confirmation" className="mb-2 block text-sm font-medium">
              Confirm password
            </label>
            <input
              id="confirmation"
              name="confirmation"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className="w-full rounded-lg border px-3 py-2.5 outline-none focus:ring-2"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-black px-4 py-2.5 font-medium text-white"
          >
            Create account
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-black underline">
            Sign in
          </Link>
        </p>
      </section>
    </main>
  )
}
