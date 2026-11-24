import Link from "next/link";
const services=[
 {title:"Social accounts",icon:"◎",href:"/dashboard/social-accounts",label:"Manage"},
 {title:"External AI",icon:"✦",href:"/dashboard/agents",label:"Connect"},
 {title:"Canva",icon:"C",href:"/dashboard/content-studio",label:"Upload design",status:"Direct import planned"},
 {title:"Google Drive",icon:"△",href:"/dashboard/content-studio",label:"Upload file",status:"Direct import planned"},
 {title:"Adobe Express",icon:"A",href:"/dashboard/content-studio",label:"Upload design",status:"Direct import planned"},
 {title:"Dropbox",icon:"◇",href:"/dashboard/content-studio",label:"Upload file",status:"Direct import planned"},
 {title:"OneDrive",icon:"☁",href:"/dashboard/content-studio",label:"Upload file",status:"Direct import planned"},
] as const;
export default function IntegrationsPage(){return <div className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Integrations</h1><Link href="/dashboard/tools">All tools</Link></header><div className="ar-integration-grid">{services.map((s,i)=><article className="ar-integration-card" key={s.title} style={{"--ar-index":Math.min(i,5)} as React.CSSProperties}><span aria-hidden="true" className="ar-integration-mark">{s.icon}</span><h2>{s.title}</h2>{"status" in s&&<small>{s.status}</small>}<Link href={s.href}>{s.label}</Link></article>)}</div></div>;}
