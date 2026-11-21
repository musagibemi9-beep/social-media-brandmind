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
 const {error:storageError}=await supabase.from("brandmind_whatsapp_connections").select("id",{count:"exact",head:true}).limit(1);
 const storageAvailable=!storageError;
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
       <p className="mt-2 text-sm text-slate-700">The Meta webhook can be verified without connecting a WhatsApp account. Receiving customer messages requires Meta signature verification, a mapped business phone and secure inbox storage.</p>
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
          ["Meta webhook verification token",setup.webhookConfigured?"Configured":"Missing"],
          ["Meta message signature secret",setup.signatureConfigured?"Configured":"Missing — required for receiving messages"],
          ["Business inbox database",storageAvailable?"Available":"Not installed"],
          ["Inbound event receiver",setup.receiverEnabled?"Enabled (verify carefully)":"Disabled"],
          ["Inbox processing worker",setup.inboxProcessorEnabled?"Enabled (verify carefully)":"Disabled"],
          ["Customer business onboarding",setup.embeddedSignupAvailable?"Configured for testing":"Not enabled"],
          ["Sending WhatsApp replies","Disabled"],
        ] as const).map(([name,value])=><div key={name} className="flex flex-wrap justify-between gap-2 py-3"><dt className="text-slate-700">{name}</dt><dd className="font-semibold text-slate-900">{value}</dd></div>)}
       </dl>
       <p className="mt-3 text-xs text-slate-600">Webhook endpoint: <code className="break-all">https://social-media-brandmind.vercel.app/api/social/whatsapp/webhook</code></p>
       <p className="mt-2 text-xs text-slate-600">The webhook verification token is different from the Meta App Secret or WhatsApp API access token. Keep credentials private in Vercel. Receiving messages remains disabled until tested brand routing and inbox storage are ready.</p>
      </section>
      <section className="rounded-md border border-slate-200 bg-white p-5">
       <h2 className="font-semibold">Business authorization</h2>
       <div className="mt-3">{setup.embeddedSignupAvailable&&storageAvailable
        ?<WhatsAppEmbeddedSignupButton brandId={brand.id}/>
        :<p className="text-sm text-slate-700">Connection is not active yet. The required Meta business settings and inbox database must be verified first. Your existing WhatsApp number is unaffected.</p>}</div>
       <h2 className="mt-5 font-semibold">Remaining work before connecting a number</h2>
       <p className="mt-2 text-sm text-slate-700">Complete Meta business onboarding; securely link a WhatsApp Business Account and phone number to this brand; add verified, idempotent message storage; then test inbound delivery, consent and outbound templates.</p>
      </section>
    </>}
   </div>
 </main>;
}
