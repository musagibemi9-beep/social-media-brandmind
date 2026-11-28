import "server-only";
import {getSupabasePublicEnv} from "@/lib/supabase/env";

export type GoogleSignInStatus="enabled"|"disabled"|"unknown";

/** Read the public Auth provider capabilities, not credentials or admin settings. */
export async function googleSignInStatus():Promise<GoogleSignInStatus>{
 try{
  const {url,publishableKey}=getSupabasePublicEnv();
  const response=await fetch(url.replace(/\/$/,"")+"/auth/v1/settings",{
   headers:{apikey:publishableKey},cache:"no-store",signal:AbortSignal.timeout(3000)
  });
  if(!response.ok)return "unknown";
  const settings=await response.json();
  return settings?.external?.google===true?"enabled":settings?.external?.google===false?"disabled":"unknown";
 }catch{return "unknown";}
}
