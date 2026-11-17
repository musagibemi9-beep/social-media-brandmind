import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {safeLocalNext} from "@/lib/auth/auth-redirect";
import VerifyAuthenticator from "./verify-authenticator";
export default async function VerifyMfaPage({searchParams}:{searchParams:Promise<{next?:string}>}){
 const params=await searchParams,next=safeLocalNext(params.next);
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)redirect("/login?next="+encodeURIComponent(next));
 const {data:level}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(level?.currentLevel==="aal2"||level?.nextLevel!=="aal2")redirect(next);
 return <main className="bm-auth-experience bm-auth-status flex min-h-screen items-center justify-center bg-[#F3F6FA] px-5 text-[#1B3764]">
  <section className="relative z-10 w-full max-w-md rounded-[24px] border border-[#D5E2ED] bg-white p-9 shadow-xl">
   <p className="text-xs font-bold uppercase tracking-[.18em] text-[#BD752F]">BrandMind · Secure sign-in</p>
   <h1 className="mt-2 text-3xl font-extrabold">One more security step</h1>
   <p className="mt-3 text-sm leading-7 text-[#5D7186]">Your account has two-factor authentication enabled. Enter a code from your authenticator app to continue.</p>
   <VerifyAuthenticator next={next}/>
  </section>
 </main>;
}
