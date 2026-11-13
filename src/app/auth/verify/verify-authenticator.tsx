"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/client";
import {safeLocalNext} from "@/lib/auth/auth-redirect";

export default function VerifyAuthenticator({next}:{next:string}){
 const [factorId,setFactorId]=useState<string|null>(null),[code,setCode]=useState(""),[message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const router=useRouter();
 useEffect(()=>{
  let canceled=false;
  (async()=>{
   const client=createClient();
   const {data,error}=await client.auth.mfa.listFactors();
   if(canceled)return;
   if(error){setMessage("Could not load the authenticator factor.");return;}
   const factor=data?.totp?.find(x=>x.status==="verified");
   if(!factor){setMessage("No verified authenticator is enrolled. Sign out and contact your workspace owner if this looks wrong.");return;}
   setFactorId(factor.id);
  })();
  return()=>{canceled=true;};
 },[]);
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(!factorId||busy)return;
  if(!/^\d{6}$/.test(code))return setMessage("Enter the six digits shown in your authenticator app.");
  setBusy(true);setMessage("");
  const client=createClient();
  const {data:challenge,error:challengeError}=await client.auth.mfa.challenge({factorId});
  if(challengeError||!challenge){setMessage("Could not request verification.");setBusy(false);return;}
  const {error}=await client.auth.mfa.verify({factorId,challengeId:challenge.id,code});
  if(error){setMessage("Invalid or expired authenticator code.");setBusy(false);return;}
  router.replace(safeLocalNext(next));router.refresh();
 }
 return <form onSubmit={submit} className="mt-6 space-y-4">
  <label htmlFor="totp-challenge" className="block text-sm font-semibold">Authenticator code</label>
  <input id="totp-challenge" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
    maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}
    placeholder="123456" className="w-full rounded-xl border border-[#CBD8E5] px-4 py-3 text-lg tracking-[.2em] text-[#1B3764]"/>
  <button type="submit" disabled={!factorId||busy} className="w-full rounded-xl bg-[#1B3764] p-3 font-semibold text-white disabled:opacity-40">
   {busy?"Verifying…":"Verify and continue"}
  </button>
  {message&&<p role="alert" className="text-xs leading-6 text-[#A25B26]">{message}</p>}
 </form>;
}
