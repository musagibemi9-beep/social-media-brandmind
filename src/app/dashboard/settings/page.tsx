import Link from "next/link";
import AccountSecurityPanel from "./security-panel";
export default function SettingsPage(){
 return <main className="bm-saas-settings-page min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-9 text-[#1B3764] sm:px-8">
  <div className="mx-auto max-w-6xl">
   <header className="bm-settings-hero mb-5 rounded-[25px] bg-[#1B3764] px-7 py-8 text-white sm:px-9">
    <p className="bm-settings-eyebrow">WORKSPACE SETTINGS</p>
    <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Settings</h1>
    <p className="bm-settings-intro">Account security, connections and plans.</p>
   </header>
   <div className="bm-settings-layout">
    <section className="bm-settings-security"><AccountSecurityPanel/></section>
    <aside className="bm-settings-shortcuts" aria-label="Workspace settings shortcuts">
      <h2>Manage your workspace</h2>
      {[
        {href:"/dashboard/social-accounts",label:"Accounts",icon:"◎",detail:"Connect and reconnect channels"},
        {href:"/dashboard/plans",label:"Plans",icon:"◈",detail:"View slots and plan options"},
        {href:"/dashboard/brands",label:"Brands",icon:"◇",detail:"Separate your brand accounts"},
        {href:"/dashboard/agents",label:"AI Agents",icon:"✦",detail:"Manage authorized assistants"},
      ].map((item) => <Link key={item.href} href={item.href} className="bm-settings-shortcut">
        <span className="bm-settings-shortcut-icon" aria-hidden="true">{item.icon}</span>
        <span><strong>{item.label}</strong><small>{item.detail}</small></span>
        <span className="bm-settings-shortcut-arrow" aria-hidden="true">↗</span>
      </Link>)}
    </aside>
   </div>
  </div>
 </main>;
}
