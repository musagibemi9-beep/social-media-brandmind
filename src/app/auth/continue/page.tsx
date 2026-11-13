import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {safeLocalNext} from "@/lib/auth/auth-redirect";
export default async function ContinueAuth({searchParams}:{
 searchParams:Promise<{next?:string}>
}){
 const params=await searchParams,next=safeLocalNext(params.next);
 const supabase=await createClient();
 const {data:claims,error}=await supabase.auth.getClaims();
 if(error||!claims?.claims?.sub)redirect("/login?next="+encodeURIComponent(next));
 const {data:level}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(level?.nextLevel==="aal2"&&level.currentLevel!=="aal2")
  redirect("/auth/verify?next="+encodeURIComponent(next));
 redirect(next==="/auth/continue"||next.startsWith("/auth/verify")?"/dashboard":next);
}
