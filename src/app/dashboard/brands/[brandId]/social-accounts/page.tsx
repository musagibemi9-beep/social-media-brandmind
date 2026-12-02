import {notFound} from "next/navigation";
import {listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {getInstagramDirectProviderConfig} from "@/lib/social/social-oauth";
import {loadProviderCapabilityMap} from "@/lib/social/provider-capabilities-server";
import BrandSocialAccounts from "./brand-social-accounts";
export default async function BrandSocialAccountsPage({params,searchParams}:{params:Promise<{brandId:string}>;searchParams:Promise<{setup?:string;filter?:string;platform?:string;returnTo?:string}>}){
 const {brandId}=await params,query=await searchParams;
 const workspaces=await listMyWorkspacesAndBrands();
 const brand=workspaces.flatMap(w=>w.brands).find(b=>b.id===brandId&&b.status!=="archived");
 if(!brand)notFound();
 const instagram=getInstagramDirectProviderConfig();
 const providerCapabilities=await loadProviderCapabilityMap();
 const initialFilter=query.filter==="attention"||query.filter==="connected"?"attention"===query.filter?"attention":"connected":"all";
 return <BrandSocialAccounts key={brandId} brandId={brand.id} brandName={brand.name} instagramDirectReady={Boolean(instagram.clientId&&instagram.clientSecret)} linkedInPagesReady={process.env.LINKEDIN_PAGE_CONNECTIONS_ENABLED==="true"} firstSetup={query.setup==="1"} initialFilter={initialFilter} providerCapabilities={providerCapabilities} initialPlatform={query.platform??undefined} returnTo={query.returnTo??undefined}/>;
}
