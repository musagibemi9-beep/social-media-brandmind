"use client";
import {useState} from "react";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
const groups=[
 {name:"Create",items:[
 {title:"Ideas, templates & feeds",href:"/dashboard/create",icon:"book-open",description:"Find your next idea"},
 {title:"Content Studio",href:"/dashboard/content-studio",icon:"pencil",description:"Create and schedule posts"},
 {title:"Design Studio",href:"/dashboard/design-studio",icon:"palette",description:"Design visual content"},
 {title:"Plan Studio",href:"/ideation-studio",icon:"layout-grid",description:"Organize ideas and plans"}]},
 {name:"Publish & measure",items:[
 {title:"Calendar",href:"/dashboard/calendar",icon:"calendar-check",description:"Manage your schedule"},
 {title:"Library",href:"/dashboard/content",icon:"book-open",description:"Find content and drafts"},
 {title:"Social history",href:"/dashboard/social-history",icon:"calendar-check",description:"Review published posts"},
 {title:"Insights",href:"/dashboard/analytics",icon:"chart-no-axes-column",description:"Explore performance"},
 {title:"Publishing recovery",href:"/dashboard/publishing/recovery",icon:"shield",description:"Review failed or uncertain posts"}]},
 {name:"Grow your business",items:[
 {title:"Brands",href:"/dashboard/brands",icon:"users",description:"Manage brand profiles"},
 {title:"Brand Intelligence",href:"/dashboard/intelligence",icon:"brain",description:"Develop brand knowledge"},
 {title:"AI Agents",href:"/dashboard/agents",icon:"bot",description:"Explore AI assistance"},
 {title:"CRM",href:"/dashboard/crm",icon:"users",description:"Manage customer opportunities"},
 {title:"Customer inbox",href:"/dashboard/crm/inbox",icon:"mail",description:"Review conversations"},
 {title:"Community",href:"/dashboard/community",icon:"message-circle",description:"Review engagement"},
 {title:"Growth Pages & Competitors",href:"/dashboard/growth",icon:"globe",description:"Link-in-Bio, Brand Kit & competitors"}]},
 {name:"Connect & configure",items:[
 {title:"Social accounts",href:"/dashboard/social-accounts",icon:"user-round",description:"Connect your channels"},
 {title:"Integrations",href:"/dashboard/integrations",icon:"globe",description:"Connect external tools"},
 {title:"Pilot Demos",href:"/dashboard/pilot-demos",icon:"play",description:"Walk through 3 synthetic brand workflows"},
 {title:"Usage & extensions",href:"/dashboard/plans",icon:"chart-no-axes-column",description:"Review capacity"},
 {title:"Developer settings",href:"/dashboard/settings?view=developer",icon:"terminal",description:"Developer connections"},
 {title:"Settings",href:"/dashboard/settings",icon:"user-round",description:"Account and preferences"}]}
] as const;
export default function ToolsPage(){
 const [query,setQuery]=useState("");
 const term=query.trim().toLowerCase();
 const visible=groups.map(g=>({...g,items:g.items.filter(t=>(t.title+" "+t.description+" "+g.name).toLowerCase().includes(term))})).filter(g=>g.items.length);
 return <div className="ar-launcher"><header className="ar-flow-heading"><div><h1>All tools</h1><p>Everything you need to create, manage and grow.</p></div><label><span className="sr-only">Find a tool</span><input className="ar-launcher-search" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a tool…"/></label></header>
 <p className="sr-only" role="status">{visible.reduce((n,g)=>n+g.items.length,0)} tools found</p>
 {visible.map(group=><section key={group.name} className="ar-launcher-group"><h2>{group.name}</h2><div className="ar-launcher-grid">{group.items.map(tool=><Link key={tool.href} href={tool.href} className="ar-launcher-tile"><AppIcon name={tool.icon} size={22}/><div><strong>{tool.title}</strong><small>{tool.description}</small></div></Link>)}</div></section>)}
 {!visible.length&&<div className="ar-flow-empty"><AppIcon name="layout-grid" size={28}/><strong>No matching tools</strong><p>Try another search.</p><button type="button" className="ar-flow-primary" onClick={()=>setQuery("")}>Clear search</button></div>}
 </div>;
}
