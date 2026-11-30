import SiteShell from "@/components/marketing/site-shell";

export const metadata = {
  title: "Privacy Policy | ARSTARCOM",
  description: "Privacy Policy for ARSTARCOM.",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPage() {
  return (
    <SiteShell information><div className="bm-legal-page min-h-screen bg-white text-zinc-950">
      <div className="mx-auto max-w-4xl px-6 py-12 lg:px-8">
        

        <article className="space-y-8">
          <header>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Legal</p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight">ARSTARCOM Privacy Policy</h1>
            <p className="mt-3 text-sm text-zinc-500">Last updated: November 26, 2026</p>
          </header>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">1. ARSTARCOM and this policy</h2>
            <p className="leading-7 text-zinc-700">ARSTARCOM is the social media management service available at <a className="underline" href="https://arstarcom.vercel.app/">https://arstarcom.vercel.app</a>. In this document, “ARSTARCOM”, “we”, “us” and “our” refer to the operator of the ARSTARCOM platform. “You” refers to the person or organization using the service. You can contact the operator through <a className="underline" href="/support">ARSTARCOM Support</a>.</p>
            <p className="leading-7 text-zinc-700">
              This Privacy Policy explains how ARSTARCOM handles information when you use the ARSTARCOM service,
              connect social accounts, create or upload content, schedule or publish content, and use related
              features.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">2. Information you provide</h2>
            <p className="leading-7 text-zinc-700">
              Depending on the features you use, ARSTARCOM may process account information, brand information,
              content and media you upload, support requests and reply email information, publishing and scheduling information, and information you provide
              when configuring your workspace.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">3. Connected social accounts</h2>
            <p className="leading-7 text-zinc-700">
              When you connect a social platform, ARSTARCOM receives the information and permissions made available
              through that platform&apos;s authorization flow. TikTok connection information may include the authorized account identifier, profile information, access and refresh credentials, and granted permissions. If you request publishing, ARSTARCOM may transmit the selected media, caption and publishing settings to TikTok and receive publishing status information. Available data and actions depend on the scopes and approvals granted by TikTok.
            </p>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM uses connected-account information to provide the social management features you request.
              Each social platform also has its own privacy policy and terms governing its services and data.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">4. How information is used</h2>
            <p className="leading-7 text-zinc-700">
              Information is used to provide and operate ARSTARCOM, authenticate connected accounts, manage brands
              and workspaces, store and publish content at your request, provide scheduling and analytics features,
              maintain security, troubleshoot problems, and improve the service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">5. Sharing and third parties</h2>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM may transmit information to third-party platforms when you explicitly use an integration,
              such as when you authorize a social account or request content to be published there. ARSTARCOM may
              also use service providers that support hosting, authentication, storage, security, and other
              technical operations.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">6. Security</h2>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM uses technical and organizational measures intended to protect information. No internet
              service can guarantee absolute security, so users should also protect their account credentials and
              connected accounts.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">7. Data retention and deletion</h2>
            <p className="leading-7 text-zinc-700">
              ARSTARCOM retains information for as long as reasonably necessary to provide the service, maintain
              account and publishing functionality, meet legitimate operational requirements, or comply with
              applicable obligations. Where ARSTARCOM provides account or connection deletion controls, you can use
              them to request deletion of the relevant information.
            </p>
            <p className="leading-7 text-zinc-700">
              Disconnecting a social account stops ARSTARCOM from using that connection for future authorized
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
              This Privacy Policy may be updated as ARSTARCOM develops or as legal and technical requirements
              change. The latest version will be published on this page with its update date.
            </p>
          </section>

          <section className="border-t border-zinc-200 pt-8">
            <p className="leading-7 text-zinc-600">
              If you have a privacy question or request, please use <a className="underline" href="/support">ARSTARCOM Support</a>.
            </p>
          </section>
        </article>

        
      </div>
    </div></SiteShell>
  );
}
