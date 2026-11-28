"use client";
import {useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import AppIcon from "@/components/app-icon";
import "./workflow-launcher.css";

type Brand={id:string;name:string};
const actions=[
 {label:"Plan",detail:"Ideas and campaigns",href:"/ideation-studio",icon:"layout-grid"},
 {label:"Design",detail:"Editable artwork",href:"/dashboard/design-studio",icon:"palette"},
 {label:"Publish",detail:"Calendar and queue",href:"/dashboard/calendar",icon:"calendar-check"},
 {label:"Engage",detail:"Customer inbox",href:"/dashboard/crm/inbox",icon:"message-circle"},
 {label:"Analyze",detail:"Performance insights",href:"/dashboard/analytics",icon:"chart-no-axes-column"},
 {label:"Connect",detail:"Social accounts",href:"/dashboard/social-accounts",icon:"globe"},
 {label:"Brand Intelligence",detail:"Voice and knowledge",href:"/dashboard/intelligence",icon:"brain"},
 {label:"AI Agents",detail:"Authorized assistants",href:"/dashboard/agents",icon:"bot"},
 {label:"Integrations",detail:"Apps and cloud imports",href:"/dashboard/integrations",icon:"globe"},
] as const;

export default function WorkflowLauncher({brands}:{brands:Brand[]}){
 const router=useRouter();
 const [brandId,setBrandId]=useState(brands.length===1?brands[0].id:"");
 const [idea,setIdea]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const inFlight=useRef(false);
 async function createDraft(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(inFlight.current)return;
  const text=idea.trim();
  if(!text||!brands.some(b=>b.id===brandId)){setMessage("Choose a brand and enter your idea.");return;}
  inFlight.current=true;setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/content",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,title:Array.from(text.split(/\r?\n/)[0]).slice(0,120).join(""),caption:text,hashtags:[],platform:"multi-platform",format:"social-post",mediaUrls:[],status:"draft"})});
   const result=await response.json();
   if(!response.ok||typeof result?.item?.id!=="string")throw new Error("Draft not confirmed");
   setMessage("Draft saved. Opening Content Studio.");
   router.push("/dashboard/content-studio?"+new URLSearchParams({brandId,contentId:result.item.id}).toString());
  }catch{
   setMessage("The draft could not be confirmed. Check your Library before trying again.");
   inFlight.current=false;setBusy(false);
  }
 }
 return <section className="ar-flow-panel ar-live-workflow" aria-labelledby="ar-live-workflow-title">
  <div className="ar-flow-section-head"><h2 id="ar-live-workflow-title">Create, publish and grow</h2><Link href="/dashboard/tools">All tools</Link></div>
  <div className="ar-live-workflow-grid">{actions.map(action=><Link key={action.href} href={action.href}><AppIcon name={action.icon} size={19}/><span><strong>{action.label}</strong><small>{action.detail}</small></span></Link>)}</div>
  {brands.length?<form onSubmit={createDraft} className="ar-live-capture"><div className="ar-live-capture-head"><div><h3>Quick capture</h3><p>Save a rough idea as a real draft. Nothing is published.</p></div><Link href="/dashboard/create">Browse ideas</Link></div>
   <label className="ar-live-capture-label"><span className="sr-only">Post idea</span><textarea required maxLength={4000} value={idea} onChange={e=>setIdea(e.target.value)} disabled={busy} placeholder="Write a hook, caption or rough idea…" rows={2}/></label>
   <div className="ar-live-capture-actions">{brands.length>1?<label><span className="sr-only">Choose brand</span><select required value={brandId} onChange={e=>setBrandId(e.target.value)} disabled={busy}><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>:<small>{brands[0].name}</small>}<button type="submit" className="ar-flow-primary" disabled={busy||!idea.trim()||!brandId}>{busy?"Saving…":"Create draft"}</button><Link href="/ideation-studio">Open Plan Studio</Link></div>
   {message&&<p role="status" className="ar-live-capture-status">{message} {!busy&&<Link href="/dashboard/content?status=draft">View drafts</Link>}</p>}
  </form>:<p className="ar-live-capture-empty">Create a brand to save your first draft. <Link href="/dashboard/brands?setup=1">Create brand</Link></p>}
 </section>;
}
