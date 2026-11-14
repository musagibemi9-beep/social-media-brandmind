import Link from "next/link";
import AgentSetupGuide from "@/components/agent-setup-guide";

export default function AgentHubPage() {
  return (
    <main className="bm-saas-agents-page bm-agent-hub-v4 min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-8 text-[#1B3764] lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="bm-agent-hub-hero relative overflow-hidden rounded-[24px] bg-[#1B3764] px-6 py-7 text-white sm:px-9">
          <p className="bm-agent-hub-eyebrow">AI AGENTS · CONNECT YOUR ASSISTANT</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Your AI, connected to your brands.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6">Choose your assistant, review access and keep publishing under your control.</p>
        </header>
        <AgentSetupGuide/>
        <section className="bm-agent-safe-workflow mt-5">
          <div><p className="bm-agent-kicker">APPROVAL-FIRST WORKFLOW</p><h2>Plan → Review → Publish</h2>
          <p>Let your assistant prepare ideas and drafts. Confirm the exact brand, content and destination before publishing.</p></div>
          <div className="bm-agent-safe-actions">
            <Link href="/ideation-studio" target="_blank" rel="noopener noreferrer">Plan Studio ↗</Link>
            <Link href="/dashboard/content-studio">Content Studio ↗</Link>
          </div>
        </section>
        <details className="bm-agent-technical-help">
          <summary>Technical compatibility and limitations</summary>
          <p>BrandMind exposes remote MCP tools for planning, drafts, scheduling and analytics. Not every AI client has been independently certified. Client access, OAuth approval, permissions and supported write actions vary by provider and plan. Developer-token access stays disabled in production.</p>
        </details>
      </div>
    </main>
  );
}
