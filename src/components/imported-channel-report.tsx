"use client";
import {useState} from "react";
import SocialPlatformIcon from "@/components/social-platform-icon";
import AnalyticsExport from "@/components/analytics-export";
type Row={id:string;name:string;platform:string;posts:number;likes:number|null;comments:number|null;shares:number|null;views:number|null};
const fields=["posts","likes","comments","shares","views"] as const;
type Field=typeof fields[number];
export default function ImportedChannelReport({rows,period,unavailable}:{rows:Row[];period:number;unavailable:boolean}){
 const [metric,setMetric]=useState<Field>("posts"),[channel,setChannel]=useState("all");
 const visible=rows.filter(r=>channel==="all"||r.id===channel),values=visible.filter(r=>r[metric]!==null);
 const max=Math.max(1,...values.map(r=>r[metric]??0));
 return <section className="ar-home-section"><div className="ar-home-section-heading"><h2>Channel performance</h2><small>Posts published in the past {period} days · latest imported measurements</small>{!unavailable&&visible.length>0&&<AnalyticsExport filename="arstarcom-channel-performance.csv" rows={[["Account","Platform","Posts","Likes","Comments","Shares","Views"],...visible.map(r=>[r.name,r.platform,r.posts,r.likes,r.comments,r.shares,r.views])]}/>}</div>
 {unavailable?<p role="alert">Imported performance unavailable.</p>:!rows.length?<div className="ar-home-card">No imported posts in this window.</div>:<div className="ar-home-card"><div className="flex flex-wrap gap-2"><label className="text-xs">Account <select aria-label="Filter chart by account" value={channel} onChange={e=>setChannel(e.target.value)} className="rounded border p-1">{[{id:"all",name:"All accounts"},...rows].map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label className="text-xs">Metric <select aria-label="Chart metric" className="rounded border p-1" value={metric} onChange={e=>setMetric(e.target.value as Field)}>{fields.map(f=><option key={f} value={f}>{f}</option>)}</select></label></div>
 <div className="ar-community-table"><table><thead><tr><th>Account</th>{fields.map(f=><th className="capitalize" key={f}>{f}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><span className="ar-insights-platform"><SocialPlatformIcon platform={r.platform} size={15}/>{r.name}</span></td>{fields.map(f=><td key={f}>{r[f]?.toLocaleString()??"—"}</td>)}</tr>)}</tbody></table></div>
 <div aria-label={metric+" by account"} className="grid gap-2">{visible.map(r=><div className="ar-insights-bar" key={r.id}><span>{r.name}</span><div><i style={{width:((r[metric]??0)/max*100)+"%"}}/></div><small>{r[metric]?.toLocaleString()??"—"}</small></div>)}</div><small>Based on the latest 1,000 imported posts. Missing metrics are not zero. Values are not period gains.</small></div>}</section>;
}
