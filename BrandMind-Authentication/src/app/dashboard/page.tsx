import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect('/login')
  }

  const email = typeof data.claims.email === 'string' ? data.claims.email : 'Authenticated user'

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between rounded-2xl border bg-white p-5 shadow-sm">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-gray-500">BrandMind</p>
            <h1 className="mt-1 text-2xl font-semibold">Dashboard</h1>
          </div>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50"
            >
              Sign out
            </button>
          </form>
        </header>

        <section className="mt-6 rounded-2xl border bg-white p-8 shadow-sm">
          <p className="text-sm text-gray-500">Signed in as</p>
          <p className="mt-1 font-medium">{email}</p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border p-5">
              <p className="text-sm font-medium">Brand Brain</p>
              <p className="mt-2 text-sm text-gray-500">Coming next</p>
            </div>
            <div className="rounded-xl border p-5">
              <p className="text-sm font-medium">Content Studio</p>
              <p className="mt-2 text-sm text-gray-500">Coming next</p>
            </div>
            <div className="rounded-xl border p-5">
              <p className="text-sm font-medium">Social Accounts</p>
              <p className="mt-2 text-sm text-gray-500">Coming next</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
