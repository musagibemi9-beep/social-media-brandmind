import SiteShell from "@/components/marketing/site-shell";

export const metadata = {
  title: "Terms of Service | ARSTARCOM",
  description: "Terms of Service for ARSTARCOM.",
  alternates: { canonical: "/terms-of-service" },
};

export default function TermsPage() {
  return (
    <SiteShell information><div className="bm-legal-page min-h-screen bg-white text-zinc-950">
      <div className="mx-auto max-w-4xl px-6 py-12 lg:px-8">
        

        <article className="space-y-8">
          <header>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Legal</p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight">ARSTARCOM Terms of Service</h1>
            <p className="mt-3 text-sm text-zinc-500">Last updated: November 26, 2026</p>
          </header>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">1. About ARSTARCOM</h2>
            <p className="leading-7 text-zinc-700">ARSTARCOM is the social media management service available at <a className="underline" href="https://arstarcom.vercel.app/">https://arstarcom.vercel.app</a>. In this document, “ARSTARCOM”, “we”, “us” and “our” refer to the operator of the ARSTARCOM platform. “You” refers to the person or organization using the service. You can contact the operator through <a className="underline" href="/support">ARSTARCOM Support</a>.</p>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM is a social media management platform that helps users organize brand information,
              create content, manage connected social accounts, schedule content, publish content, and review
              performance information.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">2. Using ARSTARCOM</h2>
            <p className="leading-7 text-zinc-700">
              You are responsible for the information and content you add to ARSTARCOM and for ensuring that
              your use of connected social platforms complies with their terms, policies, and applicable laws.
            </p>
            <p className="leading-7 text-zinc-700">
              You must only connect social accounts that you are authorized to manage. You are responsible for
              maintaining the security of your ARSTARCOM account and for actions taken through your account.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">3. Connected social platforms</h2>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM can connect with third-party social platforms. When you authorize a connection, ARSTARCOM
              uses the permissions you grant to provide the requested functionality. Third-party platforms control
              their own services, availability, policies, permissions, and account restrictions.
            </p>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM does not guarantee that a third-party platform will remain available or support a particular
              API, feature, permission, publishing format, or account type.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">4. Content and publishing</h2>
            <p className="leading-7 text-zinc-700">
              You retain responsibility for content you create, upload, schedule, or publish through ARSTARCOM.
              You should review content and publishing settings before sending content to a connected platform.
            </p>
            <p className="leading-7 text-zinc-700">
              Publishing can fail or be delayed because of platform restrictions, authentication problems, media
              requirements, network failures, moderation, rate limits, or other circumstances outside ARSTARCOM&apos;s
              control.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">5. Prohibited use</h2>
            <p className="leading-7 text-zinc-700">
              You may not use ARSTARCOM to violate applicable law, impersonate another person or organization,
              obtain unauthorized access to accounts or systems, distribute malicious software, or violate the
              rules of a connected social platform.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">6. Service changes</h2>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM may be updated, changed, suspended, or discontinued as the service develops. Third-party
              integrations may also change independently of ARSTARCOM.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">7. Disclaimer</h2>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM is provided on an as-available basis. To the extent permitted by applicable law, ARSTARCOM
              makes no guarantee that the service will always be uninterrupted, error-free, or compatible with every
              third-party platform or account.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">8. Changes to these terms</h2>
            <p className="leading-7 text-zinc-700">
              These Terms may be updated as ARSTARCOM evolves. The current version will be published on this page
              with its latest update date.
            </p>
          </section>

          <section className="border-t border-zinc-200 pt-8">
            <p className="leading-7 text-zinc-600">
              If you have a question about these Terms or your use of ARSTARCOM, please use the support or contact
              channel provided by ARSTARCOM: <a className="underline" href="/support">ARSTARCOM Support</a>. Our <a className="underline" href="/privacy-policy">Privacy Policy</a> explains how the service handles information.
            </p>
          </section>
        </article>

        
      </div>
    </div></SiteShell>
  );
}
