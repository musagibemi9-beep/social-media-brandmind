import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {describeWhatsAppSetup} from "@/lib/social/whatsapp-webhook";
import WhatsAppEmbeddedSignupButton from "@/components/whatsapp/embedded-signup-button";
export const dynamic="force-dynamic";
export default async function WhatsAppSetupPage({searchParams}:{searchParams:Promise<{brand?:string}>}){
 const supabase=await createClient();
 const {data:claims,error}=await supabase.auth.getClaims();
 if(error||!claims?.claims?.sub)return <main className="p-6">Sign in to inspect WhatsApp setup.</main>;
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands());
 const brands=workspace?.brands??[];
 const requested=(await searchParams).brand;
 const brand=brands.find(b=>b.id===requested)??brands[0]??null;
 const setup=describeWhatsAppSetup(process.env);
 return <main className="min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
   <div className="mx-auto max-w-4xl space-y-5">
    <header className="border-b border-slate-200 pb-4">
     <Link href="/dashboard/crm" className="text-xs font-semibold text-blue-700">← Leads</Link>
     <h1 className="mt-2 text-2xl font-semibold">WhatsApp Business setup</h1>
     <p className="mt-2 text-sm text-slate-700">Read-only integration checks. No messages are sent or collected by this screen.</p>
    </header>
    {!brand?<p className="rounded-md border border-slate-200 bg-white p-5 text-sm">Create a brand first.</p>:<>
      <section className="rounded-md border border-slate-200 bg-white p-5">
       <h2 className="font-semibold">Selected brand: {brand.name}</h2>
       <p className="mt-2 text-sm text-slate-700">WhatsApp is not connected. Meta Business verification, account authorization and a registered phone number are still needed.</p>
       <Link href={"/dashboard/crm/whatsapp/inbox?brand="+encodeURIComponent(brand.id)}
        className="mt-3 inline-block rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-blue-800">
         View inbox readiness
       </Link>
       {brands.length>1&&<nav aria-label="Choose brand" className="mt-3 flex flex-wrap gap-2">{brands.map(item=>
        <Link key={item.id} href={"/dashboard/crm/whatsapp?brand="+encodeURIComponent(item.id)}
          className={"rounded-md border px-3 py-2 text-xs "+(brand.id===item.id?"bg-blue-50 border-blue-300":"bg-white border-slate-300")}>{item.name}</Link>)}</nav>}
      </section>
      <section className="rounded-md border border-slate-200 bg-white p-5">
       <h2 className="font-semibold">Technical readiness</h2>
       <dl className="mt-3 divide-y divide-slate-100 text-sm">
        {([
          ["Webhook verification settings",setup.webhookConfigured?"Configured":"Not configured"],
          ["Incoming message processing","Not implemented"],
          ["Embedded Signup / business authorization","Not implemented"],
          ["Outbound customer messaging","Disabled"],
        ] as const).map(([name,value])=><div key={name} className="flex flex-wrap justify-between gap-2 py-3"><dt className="text-slate-700">{name}</dt><dd className="font-semibold text-slate-900">{value}</dd></div>)}
       </dl>
       <p className="mt-3 text-xs text-slate-600">Webhook endpoint: <code className="break-all">https://social-media-brandmind.vercel.app/api/social/whatsapp/webhook</code></p>
       <p className="mt-2 text-xs text-slate-600">For Meta developers: configure private environment variables <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> and <code>META_WHATSAPP_APP_SECRET</code>. Do not share their values in chat. Leave the inbound receiver disabled until tenant mapping and an inbox are completed.</p>
      </section>
      <section className="rounded-md border border-slate-200 bg-white p-5">
       <h2 className="font-semibold">Business authorization</h2>
       <div className="mt-3"><WhatsAppEmbeddedSignupButton brandId={brand.id}/></div>
       <h2 className="mt-5 font-semibold">Remaining work before connecting a number</h2>
       <p className="mt-2 text-sm text-slate-700">Complete Meta business onboarding; securely link a WhatsApp Business Account and phone number to this brand; add verified, idempotent message storage; then test inbound delivery, consent and outbound templates.</p>
      </section>
    </>}
   </div>
 </main>;
}
