import {NextResponse} from "next/server";
import {getOAuthRedirectBaseUrl} from "@/lib/social/social-oauth";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 return NextResponse.json({
  configured:Boolean(process.env.GOOGLE_BUSINESS_CLIENT_ID&&process.env.GOOGLE_BUSINESS_CLIENT_SECRET),
  approvalRequired:true,
  callbackUrl:getOAuthRedirectBaseUrl(request)+"/api/social/oauth/google_business/callback",
  requiredScopes:["https://www.googleapis.com/auth/business.manage"],
  note:"The Google Business Profile APIs require project approval before accounts and locations can be connected."
 },{headers:{"Cache-Control":"no-store"}});
}