"use client";
import {useMemo,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import "./workflow-launcher.css";

type Brand={id:string;name:string};
type ConnectedAccount={id:string;brand_id:string;platform:string;account_name:string|null;username:string|null};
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

export default function WorkflowLauncher({brands,accounts=[]}:{brands:Brand[];accounts?:ConnectedAccount[]}){
 const router=useRouter();
 const [brandId,setBrandId]=useState(brands.length===1?brands[0].id:"");
 const [selectedAccountIds,setSelectedAccountIds]=useState<string[]>(()=>{
  if(brands.length!==1)return [];
  const onlyBrand=accounts.filter(a=>a.brand_id===brands[0].id);
  return onlyBrand.length===1?[onlyBrand[0].id]:[];
 });
 const [idea,setIdea]=useState("");
 const [evergreen,setEvergreen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const inFlight=useRef(false);
 const brandTargets=useMemo(()=>accounts.filter(a=>a.brand_id===brandId),[accounts,brandId]);

 function handleBrandChange(nextBrandId:string){
  setBrandId(nextBrandId);
  const nextBrandTargets=accounts.filter(a=>a.brand_id===nextBrandId);
  setSelectedAccountIds(nextBrandTargets.length===1?[nextBrandTargets[0].id]:[]);
 }

 function toggleTarget(accountId:string){
  setSelectedAccountIds(curr=>curr.includes(accountId)?curr.filter(id=>id!==accountId):[...curr,accountId]);
 }

 async function createDraft(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(inFlight.current)return;
  const text=idea.trim();
  if(!text||!brands.some(b=>b.id===brandId)){setMessage("Choose a brand and enter your idea.");return;}
  inFlight.current=true;setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/content",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,title:Array.from(text.split(/\r?\n/)[0]).slice(0,120).join(""),caption:text,hashtags:[],platform:"multi-platform",format:"social-post",mediaUrls:[],status:"draft",evergreenEnabled:evergreen,evergreenRepeatDays:21})});
   const result=await response.json();
   if(!response.ok||typeof result?.item?.id!=="string")throw new Error("Draft not confirmed");
   setMessage("Draft saved. Opening Content Studio.");
   router.push("/dashboard/content-studio?"+new URLSearchParams({brandId,contentId:result.item.id}).toString());
  }catch{
   setMessage("The draft could not be confirmed. Check your Library before trying again.");
   inFlight.current=false;setBusy(false);
  }
 }
 async function queueIdeaNow(){
  if(inFlight.current)return;
  const text=idea.trim();
  if(!text||!brands.some(b=>b.id===brandId)){setMessage("Choose a brand and enter your idea.");return;}
  if(!brandTargets.length){setMessage("Connect a social channel for this brand before queueing.");return;}
  const chosen=brandTargets.filter(a=>selectedAccountIds.includes(a.id));
  if(!chosen.length){
   setMessage("Select at least one destination channel above before adding to the queue.");
   return;
  }
  const ok=window.confirm(
   `Queue this post into the next open slot${evergreen?" (Evergreen auto-repeat every 21d)":""}?\n\nDestinations:\n`+
   chosen.map(a=>`${a.platform.toUpperCase()} — ${a.account_name||a.username||"Account"}`).join("\n")
  );
  if(!ok)return;
  inFlight.current=true;setBusy(true);setMessage("");
  try{
   const qRes=await fetch("/api/publishing/queue-next",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
     newContent:{
      brandId,
      title:Array.from(text.split(/\r?\n/)[0]).slice(0,120).join("")||"Quick post",
      caption:text,
      hashtags:[],
      platform:"multi-platform",
      format:"social-post",
      mediaUrls:[],
     },
     socialAccountIds:chosen.map(a=>a.id),
     evergreenEnabled:evergreen,
     evergreenRepeatDays:21,
     evergreenCycles:3,
    }),
   });
   const qJson=await qRes.json();
   if(!qRes.ok||!qJson?.scheduledAt)throw new Error(qJson?.error||"Queue scheduling failed");
   setIdea("");
   setEvergreen(false);
   setMessage(`Queued for ${new Date(qJson.scheduledAt).toLocaleString()}${evergreen?" · Evergreen active":""}.`);
   router.refresh();
  }catch(err){
   setMessage(err instanceof Error?err.message:"Could not queue post. Check your Library.");
  }finally{
   inFlight.current=false;setBusy(false);
  }
 }
 return <section className="ar-flow-panel ar-live-workflow" aria-labelledby="ar-live-workflow-title">
  <div className="ar-flow-section-head"><h2 id="ar-live-workflow-title">Create, publish and grow</h2><Link href="/dashboard/tools">All tools</Link></div>
  <div className="ar-live-workflow-grid">{actions.map(action=><Link key={action.href} href={action.href}><AppIcon name={action.icon} size={19}/><span><strong>{action.label}</strong><small>{action.detail}</small></span></Link>)}</div>
  {brands.length?<form onSubmit={createDraft} className="ar-live-capture"><div className="ar-live-capture-head"><div><h3>Quick capture</h3><p>Save a draft or select channels and queue straight into your next recurring slot.</p></div><Link href="/dashboard/create">Browse ideas</Link></div>
   <label className="ar-live-capture-label"><span className="sr-only">Post idea</span><textarea required maxLength={4000} value={idea} onChange={e=>setIdea(e.target.value)} disabled={busy} placeholder="Write a hook, caption or rough idea…" rows={2}/></label>
   {brandId&&brandTargets.length>0&&<div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Destinations for quick queue">
    <span className="mr-1 text-[11px] font-semibold text-slate-600">Destinations:</span>
    {brandTargets.map(acc=>{
     const active=selectedAccountIds.includes(acc.id);
     return <button key={acc.id} type="button" disabled={busy} aria-pressed={active} onClick={()=>toggleTarget(acc.id)} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${active?"border-[#6500D4] bg-[#6500D4] text-white":"border-slate-300 bg-white text-slate-700 hover:border-[#6500D4]"}`}>
      <SocialPlatformIcon platform={acc.platform} size={12}/>
      <span>{acc.account_name||acc.username||acc.platform}</span>
     </button>;
    })}
   </div>}
   <div className="ar-live-capture-actions">{brands.length>1?<label><span className="sr-only">Choose brand</span><select required value={brandId} onChange={e=>handleBrandChange(e.target.value)} disabled={busy}><option value="">Choose brand</option>{brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>:<small>{brands[0].name}</small>}<label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={evergreen} disabled={busy} onChange={e=>setEvergreen(e.target.checked)} className="h-3.5 w-3.5 accent-[#6500D4]"/><span>Evergreen 21d</span></label><button type="submit" className="ar-flow-primary" disabled={busy||!idea.trim()||!brandId}>{busy?"Working…":"Create draft"}</button>{brandTargets.length>0&&<button type="button" onClick={()=>void queueIdeaNow()} disabled={busy||!idea.trim()||!brandId} className="rounded-lg border border-[#6500D4]/40 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-[#6500D4] hover:border-[#6500D4] disabled:opacity-50"><AppIcon name="zap" size={13}/> Queue next</button>}<Link href="/ideation-studio">Open Plan Studio</Link></div>
   {message&&<p role="status" className="ar-live-capture-status">{message} {!busy&&<Link href="/dashboard/calendar">View calendar</Link>}</p>}
  </form>:<p className="ar-live-capture-empty">Create a brand to save your first draft. <Link href="/dashboard/brands?setup=1">Create brand</Link></p>}
 </section>;
}
