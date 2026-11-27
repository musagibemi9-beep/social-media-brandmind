import Link from "next/link";

/** Read-only display of verified capacity and recorded activity.
 * No inferred allowances, billing, or enforcement. Keep planned offers separate.
 */
export type RecordedUsageRow={
  key:string;
  label:string;
  used:number|null;
  limit?:number;
  unit?:string;
  href?:string;
  action?:string;
};
export default function RecordedPlanUsage({rows,compact=false}:{rows:readonly RecordedUsageRow[];compact?:boolean}){
 return <section aria-label="Recorded usage" className={compact?"grid gap-2 sm:grid-cols-2":"grid gap-2 sm:grid-cols-2 lg:grid-cols-3"}>
 {rows.map(row=>{
  const used=typeof row.used==="number"&&Number.isFinite(row.used)&&row.used>=0?row.used:null;
  const limit=typeof row.limit==="number"&&Number.isFinite(row.limit)&&row.limit>=0?row.limit:null;
  const percent=used===null||limit===null?null:limit===0?(used>0?100:0):Math.min(100,Math.round(used/limit*100));
  const reached=used!==null&&limit!==null&&used>=limit;
  const near=!reached&&used!==null&&limit!==null&&limit>0&&used/limit>=.8;
  const color=reached?"#B42318":near?"#B54708":"#6500D4";
  return <article key={row.key} className="min-w-0 rounded-md border border-slate-200 p-2.5">
   <div className="flex items-center justify-between gap-2"><h3 className="text-xs font-semibold">{row.label}</h3>{row.href&&<Link href={row.href} className="text-[11px] font-medium underline">{row.action??"Manage"}</Link>}</div>
   <div className="mt-1 flex items-baseline gap-1"><strong className="text-lg font-semibold tabular-nums">{used===null?"—":used.toLocaleString("en-US")}</strong>{used!==null&&limit!==null&&<span className="text-xs">/ {limit.toLocaleString("en-US")}</span>}{row.unit&&<span className="text-[11px]">{row.unit}</span>}</div>
   {percent!==null&&used!==null&&limit!==null&&limit>0&&<div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={row.label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used,limit)} aria-valuetext={used+" of "+limit}><div className="h-full rounded-full" style={{width:percent+"%",backgroundColor:color}}/></div>}
   <p className="mt-1 text-[11px]">{used===null?"Usage unavailable":limit===null?"Recorded activity · no verified limit":reached?"Recorded capacity reached":near?Math.max(0,limit-used)+" remaining · approaching capacity":Math.max(0,limit-used)+" remaining"}{(reached||near)&&<>{' · '}<Link className="underline" href="/dashboard/plans#extensions">Explore extensions</Link></>}</p>
  </article>;
 })}
 </section>;
}
