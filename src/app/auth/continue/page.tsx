import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {safeLocalNext} from "@/lib/auth/auth-redirect";
import {firstRunStep} from "@/lib/workspaces/experience-profile";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
export default async function ContinueAuth({searchParams}:{
 searchParams:Promise<{next?:string}>
}){
 const params=await searchParams,next=safeLocalNext(params.next);
 const supabase=await createClient();
 const {data:claims,error}=await supabase.auth.getClaims();
 if(error||!claims?.claims?.sub)redirect("/login?next="+encodeURIComponent(next));
 const {data:level}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(level?.nextLevel==="aal2"&&level.currentLevel!=="aal2")
  redirect("/auth/verify?next="+encodeURIComponent("/auth/continue?next="+encodeURIComponent(next)));
 const {data:{user},error:userError}=await supabase.auth.getUser();
 if(userError||!user)redirect("/login?next="+encodeURIComponent(next));
 const hasBrand=(await listMyWorkspacesAndBrands()).some(w=>w.brands.some(b=>b.status!=="archived"));
 const step=firstRunStep(user.user_metadata,hasBrand);
 if(step)redirect("/dashboard/onboarding?step="+step);
 redirect(next==="/auth/continue"||next.startsWith("/auth/verify")?"/dashboard":next);
}
