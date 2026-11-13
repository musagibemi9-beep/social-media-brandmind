import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {safeLocalNext} from "@/lib/auth/auth-redirect";

export async function GET(request:NextRequest){
 const code=request.nextUrl.searchParams.get("code");
 const next=safeLocalNext(request.nextUrl.searchParams.get("next"));
 if(!code)return NextResponse.redirect(new URL("/login?error=OAuth%20authorization%20was%20not%20completed.",request.url));
 const supabase=await createClient();
 const {error}=await supabase.auth.exchangeCodeForSession(code);
 if(error)return NextResponse.redirect(new URL("/login?error=Google%20sign-in%20could%20not%20be%20verified.",request.url));
 return NextResponse.redirect(new URL("/auth/continue?next="+encodeURIComponent(next),request.url));
}
