import AppIcon from "@/components/app-icon";
import Link from "next/link";
import AccountSecurityPanel from "./security-panel";
export default function SettingsPage(){
 return <main className="bm-saas-settings-page ar-settings-compact min-h-[calc(100vh-4.25rem)] bg-[#F3F6FA] px-5 py-9 text-[#1B3764] sm:px-8">
  <div className="mx-auto max-w-6xl">
   <header className="bm-settings-hero mb-5 rounded-[25px] bg-[#1B3764] px-7 py-8 text-white sm:px-9">
    
    <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Settings</h1>
    
   </header>
   <div className="bm-settings-layout">
    <section className="bm-settings-security"><AccountSecurityPanel/></section>
    <aside className="bm-settings-shortcuts" aria-label="Account settings shortcuts">
      <h2>Account settings</h2>
      {[
        {href:"/dashboard/onboarding?mode=account",label:"Account use",icon:"users",detail:"Personal or business"},
        {href:"/dashboard/social-accounts",label:"Social accounts",icon:"users",detail:"Connected profiles"},
        {href:"/dashboard/plans",label:"Usage & extensions",icon:"layout-grid",detail:"Current access and optional additions"},
        {href:"/dashboard/brands",label:"Brands",icon:"layout-grid",detail:"Brand profiles"},
        {href:"/dashboard/agents",label:"AI Agents",icon:"bot",detail:"Connected assistants"},
        {href:"/dashboard/integrations",label:"Integrations",icon:"layout-grid",detail:"Connected tools"},
      ].map((item) => <Link key={item.href} href={item.href} className="bm-settings-shortcut">
        <span className="bm-settings-shortcut-icon" aria-hidden="true"><AppIcon name={item.icon}/></span>
        <span><strong>{item.label}</strong><small>{item.detail}</small></span>
        
      </Link>)}
    </aside>
   </div>
  </div>
 </main>;
}
