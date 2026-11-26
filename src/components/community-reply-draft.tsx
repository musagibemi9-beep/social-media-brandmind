"use client";
import {useState} from "react";
import Link from "next/link";
import type {ReplyTemplate} from "@/lib/community/reply-templates";
export default function CommunityReplyDraft({templates}:{templates:readonly ReplyTemplate[]}){
 const [value,setValue]=useState(""),[status,setStatus]=useState("");
 async function copy(){try{await navigator.clipboard.writeText(value);setStatus("Copied. Review before replying on the original platform.");}catch{setStatus("Clipboard unavailable. Select and copy the text manually.");}}
 return <details className="ar-settings-content"><summary>Prepare a reply</summary><div className="grid gap-2"><label className="text-xs">Template <select className="block w-full rounded border p-2" defaultValue="" onChange={e=>{const selected=templates.find(t=>t.id===e.target.value);if(selected){if(value.trim()&&!window.confirm("Replace your current reply draft?")){e.target.value="";return}setValue(selected.body);setStatus("");}e.target.value="";}}><option value="">Choose a template</option>{templates.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label><textarea aria-label="Reply draft" className="w-full rounded border p-2 text-sm" rows={3} maxLength={1000} value={value} onChange={e=>{setValue(e.target.value);setStatus("");}} placeholder="Write or edit a reply for manual review."/><div className="flex items-center gap-3"><button type="button" className="rounded bg-[#0F52BA] px-3 py-1 text-xs text-white" disabled={!value.trim()} onClick={()=>void copy()}>Copy reply</button><Link className="text-xs" href="/dashboard/settings/replies">Manage templates</Link></div><p className="text-xs">Draft only. No social reply is sent from this page.</p>{status&&<p className="text-xs" role="status">{status}</p>}</div></details>;
}
