import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {safeLocalNext} from "@/lib/auth/auth-redirect";
import {decryptSocialToken} from "@/lib/social/social-token-crypto";
type Intent={kind:string;intent:"login"|"signup";nonce:string;startedAt:number};
const cookie="arstar_google_intent";
export async function GET(request:NextRequest){
 const code=request.nextUrl.searchParams.get("code");
 const next=safeLocalNext(request.nextUrl.searchParams.get("next"));
 const respond=(path:string)=>{const response=NextResponse.redirect(new URL(path,request.url));response.cookies.set(cookie,"",{httpOnly:true,secure:request.nextUrl.protocol==="https:",sameSite:"lax",path:"/auth/callback",maxAge:0});return response;};
 const raw=request.cookies.get(cookie)?.value;
 const nonce=request.nextUrl.searchParams.get("intentNonce");
 let intent:Intent|null=null;
 if(raw&&nonce){try{const parsed=JSON.parse(await decryptSocialToken(raw)) as Intent;if(parsed.kind==="google-auth-intent-v1"&&parsed.nonce===nonce&&["login","signup"].includes(parsed.intent)&&Number.isFinite(parsed.startedAt)&&Date.now()-parsed.startedAt>=0&&Date.now()-parsed.startedAt<=600000)intent=parsed;}catch{}}
 if(!code||!intent)return respond("/login?error="+encodeURIComponent("Google authorization expired or was not completed. Start again."));
 const supabase=await createClient();
 const {data,error}=await supabase.auth.exchangeCodeForSession(code);
 if(error||!data.user)return respond((intent.intent==="signup"?"/signup":"/login")+"?error="+encodeURIComponent("Google authorization could not be verified. Try again."));
 if(intent.intent==="signup"){
  // This is a UX safeguard, not an authorization boundary. Supabase OAuth
  // returns the verified identity only after session exchange.
  const created=Date.parse(data.user.created_at);
  if(!Number.isFinite(created)||created<intent.startedAt-30000){
   await supabase.auth.signOut({scope:"local"});
   return respond("/login?message=use-signin");
  }
 }
 return respond("/auth/continue?next="+encodeURIComponent(next));
}
