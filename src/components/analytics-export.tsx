"use client";
type Cell=string|number|null;
function safeCell(value:Cell){let s=value===null?"":String(value);if(typeof value==="string"&&/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export default function AnalyticsExport({rows,filename}:{rows:Cell[][];filename:string}){
 function download(){
  const csv=rows.map(row=>row.map(safeCell).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <button type="button" className="bm-analytics-secondary" onClick={download}>Export CSV</button>;
}
