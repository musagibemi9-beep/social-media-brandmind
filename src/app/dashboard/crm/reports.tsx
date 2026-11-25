import {createClient} from "@/lib/supabase/server";
import Link from "next/link";
const sources=["manual","website","social","referral","other"] as const;
export default async function CrmReports({brandId}:{brandId:string}){
 const db=await createClient();
 const rows=await Promise.all(sources.map(async source=>{
 const base=()=>db.from("brandmind_crm_leads").select("id",{count:"exact",head:true}).eq("brand_id",brandId).eq("source",source);
 const [total,won,lost]=await Promise.all([base(),base().eq("stage","won"),base().eq("stage","lost")]);
 return {source,total:total.error?null:total.count,won:won.error?null:won.count,lost:lost.error?null:lost.count};
 }));
 const sum=(key:"total"|"won"|"lost")=>rows.some(r=>r[key]===null)?null:rows.reduce((s,r)=>s+(r[key]??0),0);
 const total=sum("total"),won=sum("won"),lost=sum("lost");
 const rate=won!==null&&lost!==null&&won+lost>0?Math.round(won/(won+lost)*100):null;
 return <section><div className="ar-simple-header"><h2>Lead performance</h2><small>All time</small></div><div className="ar-crm-metrics">{[{label:"Recorded leads",value:total},{label:"Won leads",value:won},{label:"Lost leads",value:lost},{label:"Closed lead win rate",value:rate===null?null:rate+"%"}].map(item=><div className="ar-crm-report-metric" key={item.label}><small>{item.label}</small><strong>{item.value??"—"}</strong></div>)}</div><div className="ar-crm-report-table"><table><thead><tr><th>Source</th><th>Leads</th><th>Won</th><th>Lost</th></tr></thead><tbody>{rows.map(r=><tr key={r.source}><th className="capitalize">{r.source}</th><td>{r.total??"—"}</td><td>{r.won??"—"}</td><td>{r.lost??"—"}</td></tr>)}</tbody></table></div><details><summary>About this report</summary><p>Based on recorded lead source and current stage, not verified orders or revenue. Closed lead win rate = won / (won + lost).</p></details>{total===null&&<Link href="/support">Contact support</Link>}</section>
}
