import {googleSignInStatus} from "@/lib/auth/google-provider";
import {loginWithGoogle} from "@/app/login/actions";

export default async function GoogleSignIn({next="",signup=false}:{next?:string;signup?:boolean}){
 const status=await googleSignInStatus();
 return <div className="ar-auth-google"><form action={loginWithGoogle}>
  <input type="hidden" name="next" value={next}/>
  <input type="hidden" name="intent" value={signup?"signup":"login"}/>
  <button type="submit" disabled={status!=="enabled"} className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed">
   <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.9-.4-4.3H24v8.2h11a9.4 9.4 0 0 1-4.1 6.2l6.6 5.1c3.9-3.6 6.1-8.9 6.1-15.2z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.3l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-4.8 0-8.9-3.3-10.4-7.8l-6.7 5.2C10.2 39.9 16.6 44 24 44z"/><path fill="#FBBC05" d="M12.6 28.1a12 12 0 0 1 0-8.2L5.8 14.6a20 20 0 0 0 0 18.8z"/><path fill="#EA4335" d="M24 11.5c3 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.8 14.6l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"/></svg>
   {signup?"Sign up with Google":"Continue with Google"}
  </button>
 </form>{status!=="enabled"&&<p className="mt-2 text-xs leading-relaxed text-slate-600" role="status">{status==="disabled"?"Google sign-in is not enabled yet. Continue with email.":"Google sign-in is temporarily unavailable. Continue with email or refresh to check again."}</p>}</div>;
}
