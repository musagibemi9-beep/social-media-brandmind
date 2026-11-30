"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import Link from "next/link";
type FactorStatus="loading"|"disabled"|"enabled";
export default function AccountSecurityPanel(){
 const [status,setStatus]=useState<FactorStatus>("loading"),[message,setMessage]=useState("");
 const [factorId,setFactorId]=useState<string|null>(null),[qr,setQr]=useState(""),[code,setCode]=useState("");
 const [busy,setBusy]=useState(false);
 const [qrFailed,setQrFailed]=useState(false);
 async function refresh(){
  const {data,error}=await createClient().auth.mfa.listFactors();
  if(error){setMessage("Could not load authenticator settings.");setStatus("disabled");return;}
  setStatus(data?.totp?.some(f=>f.status==="verified")?"enabled":"disabled");
 }
 useEffect(()=>{
  let active=true;
  void createClient().auth.mfa.listFactors().then(({data,error})=>{
   if(!active)return;
   if(error){setMessage("Could not load authenticator settings.");setStatus("disabled");return;}
   setStatus(data?.totp?.some(f=>f.status==="verified")?"enabled":"disabled");
  });
  return()=>{active=false;};
 },[]);
 async function begin(){
  if(busy)return;setBusy(true);setMessage("");
  try{
   const {data,error}=await createClient().auth.mfa.enroll({
    factorType:"totp",friendlyName:"BrandMind authenticator",
   });
   if(error||!data?.totp?.qr_code)throw Error("Unable to start authenticator setup.");
   setFactorId(data.id);
   setQr(data.totp.qr_code);
   setQrFailed(false);
   setMessage("Scan the QR code with your authenticator app, then enter the six-digit code. Do not share your setup code.");
  }catch(e){setMessage(e instanceof Error?e.message:"Could not enable two-factor authentication.");}
  finally{setBusy(false);}
 }
 async function restart(){
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   const client=createClient();
   const {data,error}=await client.auth.mfa.listFactors();
   if(error)throw Error("Could not check pending authenticator setups.");
   const pending=data.all.filter(f=>f.factor_type==="totp"&&f.status==="unverified"&&f.friendly_name==="BrandMind authenticator");
   for(const f of pending){
    const {error:removeError}=await client.auth.mfa.unenroll({factorId:f.id});
    if(removeError)throw Error("Could not reset the unfinished setup.");
   }
   setFactorId(null);setQr("");setQrFailed(false);setCode("");
   await refresh();
   setMessage("Unfinished setup cleared. Click Enable authenticator to try again.");
  }catch(e){setMessage(e instanceof Error?e.message:"Could not restart setup.");}
  finally{setBusy(false);}
 }
 async function verify(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!factorId||busy)return;
  if(!/^\d{6}$/.test(code)){setMessage("Enter the six-digit authenticator code.");return;}
  setBusy(true);setMessage("");
  try{
   const client=createClient();
   const {data:challenge,error:challengeError}=await client.auth.mfa.challenge({factorId});
   if(challengeError||!challenge)throw Error("Unable to start verification.");
   const {error}=await client.auth.mfa.verify({factorId,challengeId:challenge.id,code});
   if(error)throw Error("Incorrect or expired authenticator code.");
   setQr("");setFactorId(null);setCode("");
   setMessage("Two-factor authentication enabled. Sign-in will require a code from your authenticator.");
   await refresh();
  }catch(e){setMessage(e instanceof Error?e.message:"Could not verify the code.");}
  finally{setBusy(false);}
 }
 return <section className="bm-settings-security-panel rounded-[24px] border border-[#CBD8E5] bg-white p-6 shadow-[0_14px_30px_#1B376412] sm:p-8">
  <p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#AE6A2B]">Account security</p>
  <h2 className="mt-2 text-2xl font-extrabold">Sign-in security</h2>
  <p className="mt-2 text-sm leading-7 text-[#5C738A]">Secure your login with an authenticator app.</p>
  <div className="mt-5 rounded-xl border border-[#D6E2EC] bg-[#F4F7FA] p-4 text-xs font-semibold" role="status">
   {status==="loading"?"Checking your account…":status==="enabled"?"Authenticator enabled": "Authenticator not enabled"}
  </div>
  {status==="disabled"&&!factorId&&<button type="button" disabled={busy} onClick={begin}
   className="mt-5 rounded-xl bg-[#1B3764] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
   {busy?"Starting…":"Enable authenticator"}
  </button>}
  {factorId&&<form onSubmit={verify} className="mt-5 space-y-4">
   {qr&&<div className="rounded-xl bg-white p-4"><img alt="Scan this authenticator setup QR code" src={qr.startsWith("data:image/svg+xml") ? qr : "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(qr)} width={225} height={225} onError={()=>setQrFailed(true)}/>{qrFailed&&<p role="alert" className="mt-2 text-sm">QR code could not load. Restart setup to generate a new code.</p>}</div>}
   <label className="block text-sm font-semibold">Six-digit code from authenticator
    <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
     value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}
     className="mt-2 block w-full rounded-xl border border-[#CBD8E5] p-3 text-lg tracking-widest"/>
   </label>
   <button disabled={busy} type="submit" className="rounded-xl bg-[#6500D4] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#5200AA] disabled:opacity-50">Verify and enable</button>
  </form>}
  {status==="disabled"&&<button type="button" disabled={busy} onClick={restart} className="mt-3 block text-sm font-semibold underline">Restart unfinished authenticator setup</button>}
  {message&&<p role="status" className="mt-4 text-xs leading-6 text-[#A15A27]">{message}</p>}
  <details className="bm-security-help mt-5 text-xs leading-6 text-[#63788E]"><summary className="cursor-pointer">Security details</summary><p className="mt-2">SMS verification requires a supported provider. BrandMind does not store SMS credentials in your browser. Keep access to your authenticator if you change devices.</p></details>
 </section>;
}
