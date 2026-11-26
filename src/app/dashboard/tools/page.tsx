import Link from "next/link";

const groups=[
 {name:"Create",items:[{title:"Ideas, templates & feeds",href:"/dashboard/create"},{title:"Content Studio",href:"/dashboard/content-studio"},{title:"Design Studio",href:"/dashboard/design-studio"}]},
 {name:"Manage",items:[{title:"Plan Studio",href:"/ideation-studio"},{title:"Calendar",href:"/dashboard/calendar"},{title:"Library",href:"/dashboard/content"},{title:"Brand Intelligence",href:"/dashboard/intelligence"},{title:"Brands",href:"/dashboard/brands"},{title:"Publishing",href:"/dashboard/publishing/recovery"},{title:"Social history",href:"/dashboard/social-history"}]},
 {name:"Business",items:[{title:"Analytics",href:"/dashboard/analytics"},{title:"AI Agents",href:"/dashboard/agents"},{title:"Customers",href:"/dashboard/crm"},{title:"Inbox",href:"/dashboard/crm/inbox"},{title:"Community",href:"/dashboard/community"}]},
 {name:"Settings",items:[{title:"Social accounts",href:"/dashboard/social-accounts"},{title:"Integrations",href:"/dashboard/integrations"},{title:"Usage & extensions",href:"/dashboard/plans"},{title:"Developer settings",href:"/dashboard/settings?view=developer"},{title:"Settings",href:"/dashboard/settings"}]},
] as const;
export default function ToolsPage(){return <div className="ar-workspace-directory"><header className="ar-directory-heading"><h1>All tools</h1><Link href="/dashboard">Overview</Link></header>{groups.map(group=><section key={group.name} className="ar-directory-group"><h2>{group.name}</h2><div className="ar-directory-grid">{group.items.map(tool=><Link key={tool.href} className="ar-tool-tile" href={tool.href}><strong>{tool.title}</strong></Link>)}</div></section>)}</div>;}
