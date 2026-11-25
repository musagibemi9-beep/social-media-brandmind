"use client";
import {useState,useRef} from "react";
import AppIcon from "@/components/app-icon";
type Conversation={id:string;name:string;updatedAt:string};
type Message={id:string;body:string;direction:string;createdAt:string};
export default function MessengerReader({brandId,accountId,channel="messenger"}:{brandId:string;accountId:string;channel?:"messenger"|"instagram"}){
 const [rows,setRows]=useState<Conversation[]>([]),[messages,setMessages]=useState<Message[]>([]),[selected,setSelected]=useState<string|null>(null),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState("");
 const request=useRef(0);
 const label=channel==="instagram"?"Instagram messages":"Messenger";
 const endpoint=channel==="instagram"?"/api/crm/instagram/read":"/api/crm/messenger/read";
 async function load(conversation?:string){
 const serial=++request.current;setBusy(true);setError("");setMessages([]);setSelected(null);setRows([]);setLoaded(false);
 try{const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,accountId,...(conversation?{conversation}:{})}),cache:"no-store"});const data=await res.json();if(serial!==request.current)return;if(!res.ok){setError(typeof data.error==="string"?data.error:"Unable to load.");return}setRows(data.conversations??[]);setMessages(data.messages??[]);setSelected(data.selected??null);setLoaded(true)}catch{if(serial===request.current)setError("Unable to load "+label+".")}finally{if(serial===request.current)setBusy(false)}
 }
 return <section className="ar-messenger-reader"><div className="ar-simple-header"><h2>{label}</h2><button type="button" disabled={busy} onClick={()=>load()}><AppIcon name="message-circle" size={15}/> {busy?"Loading…":"Load conversations"}</button></div>
 {error&&<p role="alert">{error}</p>}{loaded&&!rows.length&&<p>No conversations.</p>}
 {rows.length>0&&<div className="ar-messenger-grid"><div>{rows.map(row=><button type="button" className="ar-inbox-row" aria-pressed={selected===row.id} key={row.id} disabled={busy} onClick={()=>load(row.id)}>{row.name}</button>)}</div><div className="ar-message-list">{selected?(messages.length?messages.map(m=><article key={m.id} className="ar-message" data-direction={m.direction}><small>{m.direction==="outbound"?"Business":m.direction==="inbound"?"Customer":"Unknown sender"} · {m.createdAt}</small><p>{m.body||"Message without text"}</p></article>):<p>No text messages.</p>):<p>Select a conversation.</p>}</div></div>}
 <small>Read only · Latest 20 conversations and messages · No import</small></section>;
}
