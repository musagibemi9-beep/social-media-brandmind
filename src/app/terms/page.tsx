import Link from "next/link";
import SiteShell from "@/components/marketing/site-shell";

export const metadata = {
  title: "Terms of Service | BrandMind",
  description: "Terms of Service for BrandMind.",
};

export default function TermsPage() {
  return (
    <SiteShell><div className="bm-legal-page min-h-screen bg-white text-zinc-950">
      <div className="mx-auto max-w-4xl px-6 py-12 lg:px-8">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          BrandMind<span className="text-blue-600">.</span>
        </Link>

        <article className="mt-12 space-y-8">
          <header>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Legal</p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight">Terms of Service</h1>
            <p className="mt-3 text-sm text-zinc-500">Last updated: October 1, 2026</p>
          </header>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">1. About BrandMind</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind is a social media management platform that helps users organize brand information,
              create content, manage connected social accounts, schedule content, publish content, and review
              performance information.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">2. Using BrandMind</h2>
            <p className="leading-7 text-zinc-700">
              You are responsible for the information and content you add to BrandMind and for ensuring that
              your use of connected social platforms complies with their terms, policies, and applicable laws.
            </p>
            <p className="leading-7 text-zinc-700">
              You must only connect social accounts that you are authorized to manage. You are responsible for
              maintaining the security of your BrandMind account and for actions taken through your account.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">3. Connected social platforms</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind can connect with third-party social platforms. When you authorize a connection, BrandMind
              uses the permissions you grant to provide the requested functionality. Third-party platforms control
              their own services, availability, policies, permissions, and account restrictions.
            </p>
            <p className="leading-7 text-zinc-700">
              BrandMind does not guarantee that a third-party platform will remain available or support a particular
              API, feature, permission, publishing format, or account type.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">4. Content and publishing</h2>
            <p className="leading-7 text-zinc-700">
              You retain responsibility for content you create, upload, schedule, or publish through BrandMind.
              You should review content and publishing settings before sending content to a connected platform.
            </p>
            <p className="leading-7 text-zinc-700">
              Publishing can fail or be delayed because of platform restrictions, authentication problems, media
              requirements, network failures, moderation, rate limits, or other circumstances outside BrandMind's
              control.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">5. Prohibited use</h2>
            <p className="leading-7 text-zinc-700">
              You may not use BrandMind to violate applicable law, impersonate another person or organization,
              obtain unauthorized access to accounts or systems, distribute malicious software, or violate the
              rules of a connected social platform.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">6. Service changes</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind may be updated, changed, suspended, or discontinued as the service develops. Third-party
              integrations may also change independently of BrandMind.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">7. Disclaimer</h2>
            <p className="leading-7 text-zinc-700">
              BrandMind is provided on an as-available basis. To the extent permitted by applicable law, BrandMind
              makes no guarantee that the service will always be uninterrupted, error-free, or compatible with every
              third-party platform or account.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">8. Changes to these terms</h2>
            <p className="leading-7 text-zinc-700">
              These Terms may be updated as BrandMind evolves. The current version will be published on this page
              with its latest update date.
            </p>
          </section>

          <section className="border-t border-zinc-200 pt-8">
            <p className="leading-7 text-zinc-600">
              If you have a question about these Terms or your use of BrandMind, please use the support or contact
              channel provided by BrandMind.
            </p>
          </section>
        </article>

        <footer className="mt-16 border-t border-zinc-100 pt-6 text-sm text-zinc-500">
          <div className="flex flex-wrap gap-5">
            <Link href="/" className="hover:text-zinc-900">BrandMind</Link>
            <Link href="/support" className="hover:text-zinc-900">Support</Link>
            <Link href="/privacy" className="hover:text-zinc-900">Privacy Policy</Link>
          </div>
        </footer>
      </div>
    </div></SiteShell>
  );
}
