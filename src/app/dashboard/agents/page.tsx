import Link from "next/link";
const endpoint="https://social-media-brandmind.vercel.app/api/mcp";
const assistants=[
 {name:"ChatGPT",state:"Existing BrandMind integration",detail:"Use BrandMind's connected app and grant permissions for each workflow."},
 {name:"Claude",state:"Remote MCP client setup",detail:"Use a compatible Claude connector that supports authenticated remote MCP and OAuth. Availability depends on your plan."},
 {name:"Gemini",state:"Compatibility not certified",detail:"Only configure through a Gemini client or agent supporting authenticated remote MCP. Direct Google-account linking is not implemented."},
];
export default function AgentHubPage(){
 return <main className="bm-saas-agents-page min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-9 text-[#1B3764] lg:px-10">
 <div className="mx-auto max-w-6xl">
  <header className="relative overflow-hidden rounded-[27px] bg-[#1B3764] px-7 py-9 text-white sm:px-10">
   <div className="pointer-events-none absolute -right-12 -top-24 h-80 w-80 rounded-full border border-[#F39530]/30 shadow-[0_0_0_45px_#F395300A,0_0_0_90px_#F3953008]"/>
   <p className="relative text-xs font-bold uppercase tracking-[.2em] text-[#FFB469]">BrandMind · Agent Hub</p>
   <h1 className="relative mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Your AI. Your brands. Your approval.</h1>
   <p className="relative mt-3 max-w-2xl text-sm leading-7 text-white/75">Connect a supported AI assistant to authorized BrandMind tools. No passwords or paid model API keys should be pasted into BrandMind.</p>
  </header>
  <section className="mt-7 grid gap-4 md:grid-cols-3" aria-label="Assistant compatibility">
   {assistants.map(a=><article key={a.name} className="rounded-[23px] border border-[#D2DFEB] bg-white p-6 shadow-[0_12px_30px_#1B376411] transition hover:-translate-y-1 hover:border-[#F39530]">
     <h2 className="text-xl font-bold">{a.name}</h2>
     <p className="mt-3 text-xs font-bold uppercase tracking-[.11em] text-[#B77532]">{a.state}</p>
     <p className="mt-3 text-sm leading-7 text-[#5A7085]">{a.detail}</p>
   </article>)}
  </section>
  <section className="mt-6 rounded-[23px] border border-[#D2DFEB] bg-white p-6 sm:p-8">
   <h2 className="text-lg font-extrabold">Remote MCP server</h2>
   <p className="mt-2 text-sm leading-6 text-[#60778E]">When your AI client supports secure remote MCP OAuth, add this server in its connector settings. Authenticate to your own BrandMind account and review the requested permissions.</p>
   <code className="mt-5 block overflow-x-auto rounded-xl bg-[#F1F6FA] p-4 text-sm font-semibold text-[#1B3764]">{endpoint}</code>
   <p className="mt-4 text-xs leading-6 text-[#6D8093]">BrandMind currently exposes workspace, planning, draft, calendar, publishing and analytics tools through MCP. Independent OAuth compatibility and per-client permission certification remain prerequisites for broad multi-user rollout.</p>
  </section>
  <section className="mt-6 rounded-[23px] border border-[#D2DFEB] bg-white p-6 sm:p-8">
   <h2 className="text-lg font-extrabold">Safe workflow</h2>
   <ol className="mt-4 grid gap-3 sm:grid-cols-3">
    {[
     ["1","Research and plan","Let your assistant develop ideas with the brand context you approve."],
     ["2","Create and review","Save a draft and inspect its caption, media and destinations."],
     ["3","Confirm publishing","Review the exact account and content before sending it to external networks."],
    ].map(([n,title,desc])=><li key={n} className="rounded-xl border border-[#E1E8F0] bg-[#FBFCFE] p-4"><span className="font-bold text-[#C77A2D]">{n}</span><h3 className="mt-2 text-sm font-bold">{title}</h3><p className="mt-2 text-xs leading-6 text-[#5C7289]">{desc}</p></li>)}
   </ol>
   <p className="mt-4 text-xs leading-6 text-[#93632F]">Developer-token access is disabled in deployed environments. Multi-user OAuth authorization and explicit action approval still require independent certification before broad SaaS access.</p>
  </section>
  <div className="mt-6 flex flex-wrap gap-3">
   <Link href="/dashboard/content-studio" className="rounded-xl bg-[#1B3764] px-5 py-3 text-sm font-bold text-white hover:bg-[#112849]">Open Content Studio</Link>
   <Link href="/ideation-studio" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-[#1B3764] px-5 py-3 text-sm font-bold">Open Ideation Studio ↗</Link>
  </div>
 </div></main>;
}
