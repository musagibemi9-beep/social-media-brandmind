import Link from "next/link";
import { redirect } from "next/navigation";
import AppIcon from "@/components/app-icon";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import AdminConsole from "./admin-console";

export const metadata = {
  title: "Platform Admin Console | ARSTARCOM",
  description: "Internal platform operations, support triage, billing reviews, infrastructure economics, and immutable audit logs.",
};
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const guard = await requirePlatformAdmin("view_overview");
  if (!guard.ok) {
    if (guard.status === 401) {
      redirect("/login?next=%2Fadmin");
    }
    if (guard.code === "MFA_STEP_UP_REQUIRED") {
      redirect("/auth/verify?next=%2Fadmin");
    }
    const needsEnrollment = guard.code === "MFA_ENROLLMENT_REQUIRED";
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f6fa] px-4 py-12 text-slate-900">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
            {needsEnrollment ? "MFA Enrollment Required" : "Access Restricted"}
          </p>
          <h1 className="mt-2 text-xl font-bold">Platform Admin Console</h1>
          <p className="mt-2 text-sm text-slate-600">{guard.error}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {needsEnrollment && (
              <Link
                href="/dashboard/settings?view=security"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0F52BA] px-4 py-2 text-xs font-semibold text-white"
              >
                <AppIcon name="shield" size={14} /> Enroll authenticator
              </Link>
            )}
            <Link
              href="/dashboard"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1B3764] px-4 py-2 text-xs font-semibold text-white"
            >
              <AppIcon name="arrow-left" size={14} /> Return to dashboard
            </Link>
            <Link
              href="/support"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800"
            >
              <AppIcon name="help-circle" size={14} /> Support centre
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <AdminConsole
      initialRole={guard.session.role}
      initialEmail={guard.session.email}
      initialSource={guard.session.source}
      bootstrapWarning={guard.session.bootstrapWarning}
    />
  );
}
