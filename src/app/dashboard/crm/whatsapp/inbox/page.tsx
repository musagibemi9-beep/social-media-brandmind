import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export default async function LegacyInbox({searchParams}:{searchParams:Promise<{brand?:string;conversation?:string}>}){
 const p=await searchParams;const query=new URLSearchParams();
 if(typeof p.brand==="string")query.set("brand",p.brand);
 if(typeof p.conversation==="string")query.set("conversation",p.conversation);
 redirect("/dashboard/crm/inbox"+(query.size?"?"+query.toString():""));
}
