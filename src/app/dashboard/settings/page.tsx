import Link from "next/link";
import AccountSecurityPanel from "./security-panel";
export default function SettingsPage(){
 return <main className="bm-saas-settings-page min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-9 text-[#1B3764] sm:px-8">
  <div className="mx-auto max-w-5xl">
   <header className="mb-7 rounded-[25px] bg-[#1B3764] px-7 py-8 text-white sm:px-9">
    <p className="text-xs font-bold uppercase tracking-[.18em] text-[#F6B267]">BrandMind · Settings</p>
    <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Your account, protected.</h1>
    <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75">Manage your security and SaaS workspace without exposing provider passwords or API tokens.</p>
   </header>
   <AccountSecurityPanel/>
   <div className="mt-6 grid gap-4 sm:grid-cols-3">
    {[
      {href:"/dashboard/social-accounts",label:"Social accounts",detail:"Manage connected providers and reconnections."},
      {href:"/dashboard/plans",label:"Account plans",detail:"Review your account slots and pricing options."},
      {href:"/dashboard/agents",label:"AI Agent Hub",detail:"Connect supported assistants to BrandMind workflows."},
    ].map(x=><Link key={x.href} href={x.href} className="rounded-xl border border-[#D6E2ED] bg-white p-5 transition hover:-translate-y-1 hover:border-[#F39530]">
      <h2 className="font-bold">{x.label}</h2><p className="mt-2 text-xs leading-5 text-[#60778C]">{x.detail}</p>
    </Link>)}
   </div>
  </div>
 </main>;
}
