import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";

export const metadata = {
  title: "Privacy Policy | BrandMind",
  description: "Privacy Policy for BrandMind.",
};

export default function PrivacyPage() {
  return (
    <SiteShell><div className="bm-legal-page min-h-screen bg-white text-zinc-950">
      <div className="mx-auto max-w-4xl px-6 py-12 lg:px-8">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          BrandMind<span className="text-blue-600">.</span>
        </Link>

        <article className="mt-12 space-y-8">
          <header>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Legal</p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight">Privacy Policy</h1>
            <p className="mt-3 text-sm text-zinc-500">Last updated: October 1, 2026</p>
          </header>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">1. What this policy covers</h2>
            <p className="leading-7 text-zinc-700">
              This Privacy Policy explains how BrandMind handles information when you use the BrandMind service,
              connect social accounts, create or upload content, schedule or publish content, and use related
              features.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">2. Information you provide</h2>
            <p className="leading-7 text-zinc-700">
              Depending on the features you use, BrandMind may process account information, brand information,
              content and media you upload, support requests and reply email information, publishing and scheduling information, and information you provide
              when configuring your workspace.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">3. Connected social accounts</h2>
            <p className="leading-7 text-zinc-700">
              When you connect a social platform, BrandMind receives the information and permissions made available
              through that platform's authorization flow. For example, a TikTok connection can provide basic account
              information and authorization to publish content when the relevant permissions have been granted.
            </p>
            <p className="leading-7 text-zinc-700">
              BrandMind uses connected-account information to provide the social management features you request.
              Each social platform also has its own privacy policy and terms governing its services and data.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">4. How information is used</h2>
            <p className="leading-7 text-zinc-700">
              Information is used to provide and operate BrandMind, authenticate connected accounts, manage brands
              and workspaces, store and publish content at your request, provide scheduling and analytics features,
              maintain security, troubleshoot problems, and improve the service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">5. Sharing and third parties</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind may transmit information to third-party platforms when you explicitly use an integration,
              such as when you authorize a social account or request content to be published there. BrandMind may
              also use service providers that support hosting, authentication, storage, security, and other
              technical operations.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">6. Security</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind uses technical and organizational measures intended to protect information. No internet
              service can guarantee absolute security, so users should also protect their account credentials and
              connected accounts.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">7. Data retention and deletion</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind retains information for as long as reasonably necessary to provide the service, maintain
              account and publishing functionality, meet legitimate operational requirements, or comply with
              applicable obligations. Where BrandMind provides account or connection deletion controls, you can use
              them to request deletion of the relevant information.
            </p>
            <p className="leading-7 text-zinc-700">
              Disconnecting a social account stops BrandMind from using that connection for future authorized
              actions. It does not necessarily delete information already stored by the third-party platform.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">8. Your choices</h2>
            <p className="leading-7 text-zinc-700">
              You can choose which social accounts to connect and which content to create, schedule, or publish.
              You can also revoke authorization through the connected platform where that option is provided.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">9. Changes to this policy</h2>
            <p className="leading-7 text-zinc-700">
              This Privacy Policy may be updated as BrandMind develops or as legal and technical requirements
              change. The latest version will be published on this page with its update date.
            </p>
          </section>

          <section className="border-t border-zinc-200 pt-8">
            <p className="leading-7 text-zinc-600">
              If you have a privacy question or request, please use the support or contact channel provided by
              BrandMind.
            </p>
          </section>
        </article>

        <footer className="mt-16 border-t border-zinc-100 pt-6 text-sm text-zinc-500">
          <div className="flex flex-wrap gap-5">
            <Link href="/" className="hover:text-zinc-900">BrandMind</Link>
            <Link href="/support" className="hover:text-zinc-900">Support</Link>
            <Link href="/terms" className="hover:text-zinc-900">Terms of Service</Link>
          </div>
        </footer>
      </div>
    </div></SiteShell>
  );
}
