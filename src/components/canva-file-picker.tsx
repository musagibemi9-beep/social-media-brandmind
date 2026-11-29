"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import MediaSourceIcon from "./media-source-icon";
type Design={id:string;title:string;pages:number|null;thumbnail?:string|null;updatedAt?:number|null};
function CanvaThumbnail({design,brandId}:{design:Design;brandId:string}){
 const target=useRef<HTMLDivElement>(null);
 const [visible,setVisible]=useState(false),[directFailed,setDirectFailed]=useState(false),[preview,setPreview]=useState<string|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{const node=target.current;if(!node)return;if(typeof IntersectionObserver==="undefined"){queueMicrotask(()=>setVisible(true));return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:"100px"});observer.observe(node);return()=>observer.disconnect();},[]);
 useEffect(()=>{
  if(!visible||(design.thumbnail&&!directFailed))return;
  const controller=new AbortController();let objectUrl:string|null=null;
  void fetch("/api/integrations/canva",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,action:"preview",designId:design.id}),cache:"no-store",signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error("Preview unavailable");
   const blob=await r.blob();if(!["image/png","image/jpeg","image/webp"].includes(blob.type)||blob.size>2_000_000)throw Error("Invalid preview");
   if(controller.signal.aborted)return;objectUrl=URL.createObjectURL(blob);setPreview(objectUrl);
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[visible,directFailed,design.thumbnail,design.id,brandId]);
 const src=preview??(!directFailed?design.thumbnail:null);
 return <div ref={target} style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center"}}>
 {visible&&src&&!failed?<img src={src} alt="" referrerPolicy="no-referrer" onError={()=>preview?setFailed(true):setDirectFailed(true)} style={{width:"100%",height:"100%",objectFit:"contain"}}/>:<div className="flex flex-col items-center gap-2 text-center"><MediaSourceIcon name="canva" size={26}/>{visible&&<span className="text-xs" style={{color:"var(--ar-ui-muted,#64748b)"}}>{failed?"Preview unavailable":"Loading preview…"}</span>}</div>}
 </div>;
}
export default function CanvaFilePicker({brandId,maxBytes,onFile,disabled=false,autoOpen=false}:{brandId:string;maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean;autoOpen?:boolean}){
 const [connected,setConnected]=useState<boolean|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[items,setItems]=useState<Design[]>([]),[query,setQuery]=useState(""),[next,setNext]=useState<string|null>(null),[selected,setSelected]=useState<Design|null>(null),[page,setPage]=useState(1);
 const mounted=useRef(false),active=useRef<AbortController|null>(null),opened=useRef(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),search=useRef<HTMLInputElement>(null);
 const [view,setView]=useState<"grid"|"list">("grid"),[previous,setPrevious]=useState<(string|null)[]>([]),[current,setCurrent]=useState<string|null>(null);
 const handler=useRef(onFile),blocked=useRef(disabled);
 useEffect(()=>{handler.current=onFile;blocked.current=disabled;},[onFile,disabled]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;active.current?.abort();};},[]);
 async function call(action:string,body:object={},signal?:AbortSignal){const r=await fetch("/api/integrations/canva",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,action,...body}),cache:"no-store",signal});const result=await r.json();if(!r.ok)throw Error(result.error||"Canva unavailable.");return result;}
 useEffect(()=>{let live=true;const check=()=>{void fetch("/api/integrations/canva",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,action:"status"}),cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("Unavailable");return r.json();}).then(r=>{if(live)setConnected(r.connected===true);}).catch(()=>{if(live)setConnected(null);});};check();window.addEventListener("focus",check);return()=>{live=false;window.removeEventListener("focus",check);};},[brandId]);
 async function run(task:(signal:AbortSignal)=>Promise<void>){if(active.current||blocked.current)return;const controller=new AbortController();active.current=controller;setBusy(true);setStatus("");try{await task(controller.signal);}catch(e){if(mounted.current&&!controller.signal.aborted)setStatus(e instanceof Error?e.message:"Canva request failed.");}finally{if(active.current===controller){active.current=null;if(mounted.current)setBusy(false);}}}
 function browse(continuation?:string|null,history:(string|null)[]=[],term=query){
  setOpen(true);setSelected(null);setItems([]);setNext(null);
  void run(async signal=>{setStatus("Loading designs…");const data=await call("list",{query:term,continuation:continuation??undefined},signal);if(!mounted.current||signal.aborted)return;setItems(Array.isArray(data.items)?data.items:[]);setCurrent(continuation??null);setPrevious(history);setNext(data.continuation??null);setStatus(data.items?.length?"":"No designs found.");});
 }
 function close(){if(active.current){active.current.abort();}setOpen(false);}
 useEffect(()=>{const node=dialog.current;if(!open||!connected||!node)return;const prior=document.activeElement as HTMLElement|null;node.showModal();search.current?.focus();return()=>{if(node.open)node.close();(prior?.isConnected?prior:trigger.current)?.focus();};},[open,connected]);
 useEffect(()=>{if(autoOpen&&connected&& !disabled&&!opened.current){opened.current=true;browse();}},[autoOpen,connected,disabled]);
 function download(){if(!selected||!Number.isInteger(page)||page<1||(selected.pages!==null&&page>selected.pages))return;const design=selected;void run(async signal=>{setStatus("Exporting selected page…");const start=await call("export",{designId:design.id,page},signal);let result:{status?:string;size?:number;url?:string;name?:string;path?:string}|null=null;for(let i=0;i<35;i++){if(signal.aborted)return;await new Promise<void>(resolve=>setTimeout(resolve,2000));if(signal.aborted)return;result=await call("poll",{ticket:start.ticket},signal);if(result?.status==="success")break;}if(result?.status!=="success"||typeof result.size!=="number"||typeof result.url!=="string"||typeof result.name!=="string"||typeof result.path!=="string")throw Error("Export is not ready. Try again.");try{if(result.size>maxBytes)throw Error("This export exceeds the editor limit of "+(maxBytes/1000000).toFixed(1)+" MB.");const r=await fetch(result.url,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal});if(!r.ok)throw Error("Export download failed.");const blob=await r.blob();if(blob.size!==result.size||blob.size>maxBytes)throw Error("Invalid export size.");if(!mounted.current||signal.aborted)return;if(blocked.current)throw Error("Editor is busy. Choose the design again.");await handler.current(new File([blob],result.name,{type:"image/png"}));setStatus("Design handed to editor. Check upload status.");setOpen(false);}finally{if(result?.path)await call("discard",{path:result.path}).catch(()=>undefined);}});}
 const cardStyle={borderColor:"var(--ar-ui-line,#d8dde8)",color:"var(--ar-ui-ink,#172033)"};
 const inputStyle={...cardStyle,background:"var(--ar-ui-panel,#fff)"};
 const control="inline-flex min-h-9 items-center justify-center rounded-md border px-3 py-2 text-xs font-medium";
 const date=(d:Design)=>d.updatedAt?new Date(d.updatedAt*1000).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"";
 return <section className="min-w-0 self-start">
 {connected===false?<a className="ar-media-provider-button" href={"/api/integrations/canva?action=connect&brandId="+encodeURIComponent(brandId)} target="_blank" rel="noopener noreferrer"><MediaSourceIcon name="canva" size={22}/><span>Connect</span></a>:<button ref={trigger} type="button" className="ar-media-provider-button" disabled={disabled||busy||connected!==true} onClick={()=>browse()} title="Browse Canva designs"><MediaSourceIcon name="canva" size={22}/><span>Canva</span></button>}
 <p className="mt-1 text-xs" style={{color:"var(--ar-ui-muted,#64748b)"}}>{connected?"Connected":connected===false?"Not connected":"Checking connection…"}</p>
 {!open&&status&&<p role="status" className="mt-1 text-xs">{status}</p>}
 {open&&connected&&typeof document!=="undefined"&&createPortal(
 <dialog ref={dialog} aria-labelledby="canva-picker-title" onCancel={e=>{e.preventDefault();if(!busy)close();}} onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget&&!busy){const bounds=e.currentTarget.getBoundingClientRect();if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)close();}}} className="ar-canva-picker-dialog" style={{position:"fixed",inset:0,margin:"auto",padding:0,width:"min(1000px, calc(100vw - 24px))",maxWidth:"none",maxHeight:"min(82dvh, 790px)",overflow:"hidden",border:"1px solid var(--ar-ui-line,#d8dde8)",borderRadius:14,background:"var(--ar-ui-panel,#fff)",color:"var(--ar-ui-ink,#172033)",boxShadow:"0 24px 80px #0004"}}>
 <style>{".ar-canva-picker-dialog::backdrop{background:rgba(15,23,42,.55)}"}</style>
 <div style={{display:"flex",flexDirection:"column",maxHeight:"min(82dvh, 790px)",minHeight:0}}>
 <header className="flex items-center justify-between gap-3 border-b px-5 py-4" style={cardStyle}>
 <div className="flex min-w-0 items-center gap-3"><MediaSourceIcon name="canva" size={32}/><div className="min-w-0"><h2 id="canva-picker-title" className="text-lg font-semibold">Choose designs</h2><p className="text-xs" style={{color:"var(--ar-ui-muted,#64748b)"}}>Canva · Connected</p></div></div>
 <button type="button" aria-label="Close design picker" disabled={busy} onClick={close} className={control} style={inputStyle}>✕</button>
 </header>
 <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3" style={cardStyle}>
 <div className="flex min-w-[160px] flex-1 items-center gap-2"><input ref={search} type="search" aria-label="Search Canva designs" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.stopPropagation();if(!busy)browse(null,[],query);}}} placeholder="Search your designs…" maxLength={100} disabled={busy} className="min-h-9 min-w-0 flex-1 rounded-md border px-3 text-sm" style={inputStyle}/><button disabled={busy} type="button" className={control} style={inputStyle} onClick={()=>browse(null,[],query)}>Search</button></div>
 <div className="flex items-center gap-1" aria-label="Display mode"><button type="button" aria-label="Grid view" aria-pressed={view==="grid"} className={control} style={{...inputStyle,background:view==="grid"?"#0F52BA":inputStyle.background,color:view==="grid"?"#fff":inputStyle.color}} onClick={()=>setView("grid")}>Grid</button><button type="button" aria-label="List view" aria-pressed={view==="list"} className={control} style={{...inputStyle,background:view==="list"?"#0F52BA":inputStyle.background,color:view==="list"?"#fff":inputStyle.color}} onClick={()=>setView("list")}>List</button></div>
 </div>
 <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" style={{minHeight:160,overscrollBehavior:"contain"}}>
 {!items.length&&<div className="py-12 text-center text-sm" role="status" style={{color:"var(--ar-ui-muted,#64748b)"}}>{status||"No designs found."}</div>}
 <div style={{display:"grid",gridTemplateColumns:view==="grid"?"repeat(auto-fill,minmax(min(100%,175px),1fr))":"minmax(0,1fr)",gap:12}}>
 {items.map(d=>{const chosen=selected?.id===d.id;return <button key={d.id} type="button" aria-pressed={chosen} disabled={busy||disabled} onClick={()=>{setSelected(d);setPage(1);}} title={d.title} className="min-w-0 rounded-lg border text-left" style={{...inputStyle,borderColor:chosen?"#0F52BA":inputStyle.borderColor,boxShadow:chosen?"0 0 0 1px #0F52BA":"none",overflow:"hidden",display:view==="list"?"flex":"block",alignItems:"center"}}>
 <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"center",aspectRatio:"4/3",width:view==="list"?80:"100%",flexShrink:0,background:"var(--ar-ui-soft,#e8edf4)",overflow:"hidden"}}>
 <CanvaThumbnail key={d.id+":"+String(d.thumbnail??"")} design={d} brandId={brandId}/>
 {chosen&&<span aria-hidden="true" style={{position:"absolute",top:6,right:6,borderRadius:"50%",background:"#0F52BA",color:"#fff",width:22,height:22,textAlign:"center",lineHeight:"22px"}}>✓</span>}
 </div>
 <div className="min-w-0 p-3"><div className="truncate text-sm font-semibold">{d.title}</div><div className="mt-1 text-xs" style={{color:"var(--ar-ui-muted,#64748b)"}}>{d.pages===null?"Page count unavailable":d.pages+" "+(d.pages===1?"page":"pages")}{date(d)?" · "+date(d):""}</div></div>
 </button>;})}
 </div>
 {(previous.length>0||next)&&<div className="mt-4 flex justify-between gap-2"><button type="button" className={control} style={inputStyle} disabled={busy||!previous.length} onClick={()=>browse(previous.at(-1)??null,previous.slice(0,-1))}>Previous</button><button type="button" className={control} style={inputStyle} disabled={busy||!next} onClick={()=>browse(next,[...previous,current])}>Next</button></div>}
 </div>
 <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4" style={cardStyle}>
 <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{selected?selected.title:"Select a design"}</p><p role="status" aria-live="polite" className="text-xs" style={{color:"var(--ar-ui-muted,#64748b)"}}>{status||(selected?"Imports one page as PNG.":"Choose a design to continue.")}</p></div>
 <div className="flex flex-wrap items-center gap-2">{selected&&<label className="flex items-center gap-2 text-xs">Page <input aria-label="Page to import" type="number" min={1} max={selected.pages??10000} value={page} disabled={busy} onChange={e=>setPage(Number(e.target.value))} className="w-20 rounded-md border p-2" style={inputStyle}/>{selected.pages!==null?" / "+selected.pages:""}</label>}<button type="button" disabled={busy} className={control} style={inputStyle} onClick={close}>Cancel</button><button type="button" disabled={busy||disabled||!selected||!Number.isInteger(page)||page<1||(selected.pages!==null&&page>selected.pages)} onClick={download} className={control} style={{borderColor:"#0F52BA",background:"#0F52BA",color:"#fff",opacity:busy||disabled||!selected?0.55:1}}>{busy?"Working…":"Import PNG"}</button></div>
 </footer>
 </div></dialog>,document.body)}
 </section>;
}
