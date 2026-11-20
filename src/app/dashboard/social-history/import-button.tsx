"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";

export default function ImportHistoryButton({brandId,accountId,platform}:{brandId:string;accountId:string;platform:string}){
 const [working,setWorking]=useState(false),[notice,setNotice]=useState("");
 const [more,setMore]=useState(false);
 const router=useRouter();
 async function importPosts(){
  if(working)return;setWorking(true);setNotice("");
  try{
   const response=await fetch("/api/social/post-archive",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brandId,accountId})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Could not import posts.");
   setMore(Boolean(result.moreAvailable));
   setNotice(`Imported ${result.imported} ${platform} post${result.imported===1?"":"s"}. ${result.moreAvailable?"More older posts are available; continue importing.":"History caught up for now."}`);
   router.refresh();
  }catch(error){setNotice(error instanceof Error?error.message:"Import failed.")}
  finally{setWorking(false)}
 }
 return <div className="flex flex-col items-start gap-1"><button type="button" disabled={working} onClick={()=>void importPosts()} className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60">{working?"Importing…":more?"Continue importing older posts":"Import posts"}</button>{notice&&<p className="max-w-xs text-xs text-slate-600" role="status">{notice}</p>}</div>;
}
