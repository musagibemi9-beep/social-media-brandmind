import Link from 'next/link'

export default function AuthErrorPage() {
  return (
    <main className="bm-auth-status bm-auth-experience flex min-h-screen items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border p-8 shadow-sm">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-gray-500">
          ARSTARCOM
        </p>
        <h1 className="text-2xl font-semibold">Authentication link could not be verified</h1>
        <p className="mt-3 text-sm text-gray-600">
          The link may have expired or already been used. Return to login and request a new
          authentication email.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-lg bg-black px-4 py-2 text-sm font-medium text-white"
        >
          Return to login
        </Link>
      </section>
    </main>
  )
}
