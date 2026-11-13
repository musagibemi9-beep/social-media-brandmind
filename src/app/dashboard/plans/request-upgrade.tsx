"use client";
import {useState} from "react";
export default function RequestUpgrade({workspaceId,planKey}:{workspaceId:string;planKey:"creator"|"studio"}){
 const [loading,setLoading]=useState(false),[status,setStatus]=useState("");
 async function request(){
  if(loading)return;setLoading(true);setStatus("");
  try{
   const response=await fetch("/api/billing/upgrade-request",{
     method:"POST",headers:{"Content-Type":"application/json"},
     body:JSON.stringify({workspaceId,planKey}),
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||"Unable to send request.");
   setStatus(result.message);
  }catch(error){setStatus(error instanceof Error?error.message:"Request could not be completed.");}
  finally{setLoading(false);}
 }
 return <div>
  <button type="button" disabled={loading||!workspaceId} onClick={request}
    className="mt-5 w-full rounded-xl border border-[#F39530] bg-[#F39530] px-4 py-3 text-sm font-bold text-[#1B3764] transition hover:bg-[#FFC17B] disabled:opacity-50">
    {loading?"Recording…":"Request upgrade access"}
  </button>
  {status&&<p role="status" className="mt-3 text-xs leading-5 text-white/70">{status}</p>}
 </div>;
}
