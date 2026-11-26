import AppIcon from "@/components/app-icon";
import Link from "next/link";
import AccountSecurityPanel from "./security-panel";
const groups=[
 {name:"Account",items:[{href:"/dashboard/onboarding?mode=account",label:"Account use",icon:"users",detail:"Personal or business"},{href:"/dashboard/onboarding?step=preferences",label:"Preferences",icon:"layout-grid",detail:"Role, tools and priority channels"}]},
 {name:"Organization",items:[{href:"/dashboard/brands",label:"Brands",icon:"layout-grid",detail:"Brand profiles"},{href:"/dashboard/social-accounts",label:"Channels",icon:"users",detail:"Connected profiles"},{href:"/dashboard/plans",label:"Usage & extensions",icon:"layout-grid",detail:"Current access and optional additions"}]},
 {name:"Features",items:[{href:"/dashboard/intelligence",label:"Brand intelligence",icon:"layout-grid",detail:"Identity and approved knowledge"},{href:"/dashboard/crm",label:"Customers",icon:"users",detail:"Customer management"}]},
 {name:"Connectivity",items:[{href:"/dashboard/integrations",label:"Integrations",icon:"layout-grid",detail:"Connected tools and cloud imports"},{href:"/dashboard/agents",label:"AI Agents",icon:"bot",detail:"Connected assistants"}]}
] as const;
export default function SettingsPage(){return <main className="bm-saas-settings-page ar-settings-compact min-h-[calc(100vh-4.25rem)] px-4 py-5 sm:px-6">
 <div className="mx-auto max-w-6xl"><header className="bm-settings-hero mb-4"><h1>Settings</h1></header><div className="bm-settings-layout"><section className="bm-settings-security"><AccountSecurityPanel/></section><aside className="bm-settings-shortcuts" aria-label="Account settings shortcuts"><h2>Settings directory</h2>{groups.map(group=><section key={group.name} className="ar-setting-group"><h3>{group.name}</h3>{group.items.map(item=><Link key={item.href} href={item.href} className="bm-settings-shortcut"><span className="bm-settings-shortcut-icon" aria-hidden="true"><AppIcon name={item.icon}/></span><span><strong>{item.label}</strong><small>{item.detail}</small></span></Link>)}</section>)}</aside></div></div>
 </main>;}
