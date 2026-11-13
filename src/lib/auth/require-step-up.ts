import {createClient} from "@/lib/supabase/server";
/** Existing users without enrolled MFA can continue. Users with an enrolled
 * second factor must complete it before sensitive account changes. */
export async function requireVerifiedStepUp(): Promise<boolean>{
 const supabase=await createClient();
 const {data:claims,error:claimsError}=await supabase.auth.getClaims();
 if(claimsError||!claims?.claims?.sub)return false;
 const {data,error}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(error||!data)return false;
 return data.nextLevel!=="aal2"||data.currentLevel==="aal2";
}
