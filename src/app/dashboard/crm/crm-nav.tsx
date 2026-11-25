import Link from "next/link";
import AppIcon from "@/components/app-icon";
export type CrmView="overview"|"leads"|"contacts"|"customers"|"inbox"|"followups"|"reports"|"email"|"website";
export function crmHref(view:CrmView,brandId?:string){
 const params=new URLSearchParams();
 if(brandId)params.set("brand",brandId);
 if(view==="inbox")return "/dashboard/crm/inbox"+(params.size?"?"+params.toString():"");
 if(view!=="overview")params.set("view",view);
 return "/dashboard/crm"+(params.size?"?"+params.toString():"");
}
export default function CrmNav({view,brandId}:{view:CrmView;brandId?:string}){
 const tabs:{view:CrmView;label:string;icon:string}[]=[{view:"overview",label:"Overview",icon:"layout-grid"},{view:"inbox",label:"Inbox",icon:"message-circle"},{view:"leads",label:"Leads",icon:"layout-grid"},{view:"contacts",label:"Contacts",icon:"users"},{view:"customers",label:"Customers",icon:"users"},{view:"followups",label:"Follow-ups",icon:"calendar-check"},{view:"reports",label:"Reports",icon:"chart-no-axes-column"},{view:"email",label:"Email drafts",icon:"mail"},{view:"website",label:"Website leads",icon:"globe"}];
 return <nav className="ar-crm-nav" aria-label="CRM">{tabs.map(tab=><Link key={tab.view} href={crmHref(tab.view,brandId)} aria-current={view===tab.view?"page":undefined}><AppIcon name={tab.icon} size={15}/>{tab.label}</Link>)}</nav>;
}
