import AppIcon from "@/components/app-icon";
import Link from "next/link";
const services=[
 {title:"Social accounts",icon:"users",href:"/dashboard/social-accounts",label:"Manage"},
 {title:"External AI",icon:"bot",href:"/dashboard/agents",label:"Connect"},
 {title:"Canva",icon:"layout-grid",href:"/dashboard/content-studio",label:"Upload design"},
 {title:"Google Drive",icon:"layout-grid",href:"/dashboard/content-studio",label:"Upload file"},
 {title:"Adobe Express",icon:"layout-grid",href:"/dashboard/content-studio",label:"Upload design"},
 {title:"Dropbox",icon:"layout-grid",href:"/dashboard/content-studio",label:"Upload file"},
 {title:"OneDrive",icon:"layout-grid",href:"/dashboard/content-studio",label:"Upload file"},
] as const;
export default function IntegrationsPage(){return <div className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Integrations</h1><Link href="/dashboard/tools">All tools</Link></header><div className="ar-integration-grid">{services.map((s,i)=><article className="ar-integration-card" key={s.title} style={{"--ar-index":Math.min(i,5)} as React.CSSProperties}><span aria-hidden="true" className="ar-integration-mark"><AppIcon name={s.icon}/></span><h2>{s.title}</h2><small>{"Connect"===s.label||"Manage"===s.label?"":"Manual upload"}</small><Link href={s.href}>{s.label}</Link></article>)}</div></div>;}
