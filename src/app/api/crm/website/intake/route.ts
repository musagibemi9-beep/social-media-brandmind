import {NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {createAdminClient} from "@/lib/supabase/admin";
import {parseWebsiteInquiry} from "@/lib/crm/website-inquiry";
import {boundedJson} from "@/lib/crm/bounded-json";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 const auth=request.headers.get("authorization")??"";
 if(!/^Bearer arw_[A-Za-z0-9_-]{43}$/.test(auth))return reply({error:"Unauthorized."},401);
 let value:unknown;try{value=await boundedJson(request)}catch{return reply({error:"Invalid submission."},400)}
 const inquiry=parseWebsiteInquiry(value);
 if(!inquiry)return reply({error:"Invalid submission or missing consent."},400);
 try{
 const {data,error}=await createAdminClient().rpc("arstarcom_receive_website_inquiry",{p_hash:createHash("sha256").update(auth.slice(7)).digest("hex"),p_submission:inquiry.submissionId,p_name:inquiry.name,p_email:inquiry.email,p_company:inquiry.company,p_message:inquiry.message,p_consent:true});
 if(error)return reply({error:"Intake unavailable."},503);
 if(data==="unauthorized")return reply({error:"Unauthorized."},401);
 if(data==="limited")return reply({error:"Submission limit reached."},429);
 if(data==="duplicate")return reply({received:true,duplicate:true});
 if(data==="received")return reply({received:true},201);
 return reply({error:"Invalid submission."},400);
 }catch{return reply({error:"Intake unavailable."},503)}
}
