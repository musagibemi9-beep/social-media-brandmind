import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : "Account";

  const workspaces = await listMyWorkspacesAndBrands();
  const brandCount = workspaces.reduce((total, workspace) => total + (workspace.brands?.length ?? 0), 0);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">BrandMind</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Dashboard</h1>
            <p className="mt-2 text-sm text-slate-600">Signed in as {email}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Sign out
            </button>
          </form>
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card title="Brands" value={String(brandCount)} href="/dashboard/brands" />
          <Card title="Brand Brain" value="Ready" href="/dashboard/brands" />
          <Card title="Content Studio" value="Coming next" />
          <Card title="Social Accounts" value="Coming next" />
        </section>

        <section className="mt-8 rounded-2xl bg-white p-7 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">Next action</p>
          <h2 className="mt-2 text-2xl font-bold text-slate-950">Teach BrandMind about a brand</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Create a brand profile first. Later, Brand Brain will combine this approved profile with websites, documents, assets, and other knowledge sources.
          </p>
          <Link href="/dashboard/brands" className="mt-5 inline-flex rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800">
            Open Brand Brain
          </Link>
        </section>
      </div>
    </main>
  );
}

function Card({ title, value, href }: { title: string; value: string; href?: string }) {
  const content = (
    <>
      <p className="text-sm font-medium text-slate-500">{title}</p>
      <p className="mt-2 text-xl font-bold text-slate-950">{value}</p>
    </>
  );

  return href ? (
    <Link href={href} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 hover:ring-slate-400">
      {content}
    </Link>
  ) : (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">{content}</div>
  );
}
