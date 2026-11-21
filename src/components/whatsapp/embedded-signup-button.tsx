"use client";
import {useEffect,useRef,useState} from "react";
type SignupConfig={state:string;appId:string;configId:string};
type MetaSdk={init:(options:Record<string,unknown>)=>void;login:(callback:(response:{authResponse?:{code?:string}})=>void,options:Record<string,unknown>)=>void};
declare global{interface Window{FB?:MetaSdk;fbAsyncInit?:()=>void}}
type SignedFinish={wabaId:string;phoneNumberId:string};
function parseFinish(payload:unknown):SignedFinish|null{
 try{
  const data=typeof payload==="string"?JSON.parse(payload):payload;
  if(!data||data.type!=="WA_EMBEDDED_SIGNUP"||data.event!=="FINISH")return null;
  const waba=data.data?.waba_id,phone=data.data?.phone_number_id;
  if(typeof waba!=="string"||typeof phone!=="string"||!/^\d{5,100}$/.test(waba)||!/^\d{5,100}$/.test(phone))return null;
  return {wabaId:waba,phoneNumberId:phone};
 }catch{return null}
}
const acceptedOrigins=new Set(["https://www.facebook.com","https://web.facebook.com","https://facebook.com"]);
export default function WhatsAppEmbeddedSignupButton({brandId}:{brandId:string}){
 const [working,setWorking]=useState(false),[message,setMessage]=useState("");
 const finish=useRef<SignedFinish|null>(null);
 const loginCode=useRef<string|null>(null);
 const finishWaiter=useRef<((value:SignedFinish|null)=>void)|null>(null);
 useEffect(()=>{
  const listener=(event:MessageEvent)=>{
   if(!acceptedOrigins.has(event.origin))return;
   const parsed=parseFinish(event.data);
   if(parsed){
    finish.current=parsed;
    if(finishWaiter.current){const resolve=finishWaiter.current;finishWaiter.current=null;resolve(parsed);}
   }
  };
  window.addEventListener("message",listener);
  return()=>{window.removeEventListener("message",listener);finishWaiter.current=null;};
 },[]);
 async function start(){
  if(working)return;
  setWorking(true);setMessage("");finish.current=null;loginCode.current=null;
  try{
   const response=await fetch("/api/social/whatsapp/signup/session",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({brandId}),cache:"no-store"});
   const cfg=await response.json() as SignupConfig&{error?:string};
   if(!response.ok)throw new Error(cfg.error||"Onboarding is unavailable.");
   if(!window.FB)throw new Error("Meta Business Login SDK is unavailable. Allow necessary browser scripts.");
   window.FB.init({appId:cfg.appId,autoLogAppEvents:false,xfbml:false,version:"v24.0"});
   // Meta's FB.login expects a synchronous callback. Run asynchronous
   // completion separately so the SDK never receives an async function.
   window.FB.login(result=>{
    void (async()=>{
    try{
    const code=result.authResponse?.code;
    if(!code){setMessage("Meta authorization was cancelled or incomplete.");setWorking(false);return}
    loginCode.current=code;
    // Meta sends the FINISH postMessage independently of the login callback.
    // Wait for it instead of relying on an arbitrary fixed 650 ms delay.
    const finished=finish.current ?? await new Promise<SignedFinish|null>(resolve=>{
      const timer=window.setTimeout(()=>{
        finishWaiter.current=null;
        resolve(null);
      },8000);
      finishWaiter.current=value=>{window.clearTimeout(timer);resolve(value);};
      if(finish.current){const respond=finishWaiter.current;finishWaiter.current=null;respond(finish.current);}
    });
    if(!finished){setMessage("Meta authorization returned, but the WhatsApp number was not confirmed. Complete the provider steps and retry.");setWorking(false);return}
    const resultResponse=await fetch("/api/social/whatsapp/signup/complete",{
     method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
     body:JSON.stringify({state:cfg.state,code:loginCode.current,wabaId:finished.wabaId,phoneNumberId:finished.phoneNumberId}),
    });
    const outcome=await resultResponse.json() as {connected?:boolean;error?:string};
    setMessage(resultResponse.ok&&outcome.connected
      ?"Business authorization saved. Customer messaging remains disabled until the inbox is certified."
      :outcome.error||"WhatsApp authorization could not be completed.");
    setWorking(false);
    }catch(error){setMessage(error instanceof Error?error.message:"Meta authorization could not be completed.");setWorking(false)}
    })();
   },{config_id:cfg.configId,response_type:"code",override_default_response_type:true,
      // The Meta Embedded Signup Builder is configured for ES v4. Do not
      // force the retired v3 session selector in this launch.
      extras:{setup:{}}});
  }catch(e){setMessage(e instanceof Error?e.message:"WhatsApp signup failed.");setWorking(false)}
 }
 useEffect(()=>{
  const src="https://connect.facebook.net/en_US/sdk.js";
  if(document.querySelector('script[data-bm-meta-sdk]'))return;
  const script=document.createElement("script");script.src=src;script.async=true;script.defer=true;script.dataset.bmMetaSdk="true";
  document.head.appendChild(script);
 },[]);
 return <div className="space-y-2">
  <button type="button" disabled={working} onClick={()=>void start()}
   className="rounded-md border border-[#1b3764] bg-[#1b3764] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
   {working?"Starting WhatsApp authorization…":"Connect WhatsApp Business"}
  </button>
  {message&&<p role="status" className="text-sm text-slate-700">{message}</p>}
  <p className="text-xs text-slate-600">Each eligible business authorizes its own WhatsApp Business Account. Messages are not enabled at this stage.</p>
 </div>;
}
