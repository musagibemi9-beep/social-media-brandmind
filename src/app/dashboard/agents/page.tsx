import Link from "next/link";
import AgentSetupGuide from "@/components/agent-setup-guide";

export default function AgentHubPage() {
  return (
    <main className="bm-saas-agents-page bm-agent-hub-v4 min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-8 text-[#1B3764] lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="bm-agent-hub-hero relative overflow-hidden rounded-[24px] bg-[#1B3764] px-6 py-7 text-white sm:px-9">
          
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">AI Agents</h1>
          
        </header>
        <AgentSetupGuide/>
        <div className="ar-inline-actions"><Link href="/ideation-studio">Plan Studio</Link><Link href="/dashboard/content-studio">Content Studio</Link><Link href="/dashboard/plans">Usage</Link></div>
      </div>
    </main>
  );
}
