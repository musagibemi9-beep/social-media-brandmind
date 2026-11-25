"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {createAdminClient} from "@/lib/supabase/admin";
import {crmBrandScope} from "@/lib/crm/brand-scope";
import {inboxUuid} from "@/lib/crm/inbox-navigation";
export async function reviewWebsiteInquiry(form:FormData){
 const scope=await crmBrandScope(form.get("brandId"),true);
 if(!scope)redirect("/dashboard/crm?view=website");
 const inquiry=form.get("inquiryId"),decision=form.get("decision");
 const back=(status:string)=>"/dashboard/crm?view=website&brand="+encodeURIComponent(scope.brand.id)+"&websiteStatus="+status;
 if(!inboxUuid(inquiry)||(decision!=="accept"&&decision!=="dismiss"))redirect(back("invalid"));
 let status="failed";
 try{const r=await createAdminClient().rpc("arstarcom_review_website_inquiry",{p_brand:scope.brand.id,p_inquiry:inquiry,p_user:scope.userId,p_decision:decision});if(!r.error&&["accepted","linked","dismissed","review_required","opted_out","unavailable"].includes(r.data))status=r.data}catch{}
 revalidatePath("/dashboard/crm");redirect(back(status));
}
