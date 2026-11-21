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
 // An explicitly requested brand must never silently switch to another workspace brand.
 const brand=requested?brands.find(b=>b.id===requested)??null:brands[0]??null;
 if(requested&&!brand)return <main className="min-h-screen bg-[#f7f8fa] p-6 text-slate-900"><h1 className="text-lg font-semibold">Brand access denied</h1><p className="mt-2 text-sm">Select a brand you administer from your BrandMind workspace.</p><Link href="/dashboard/social-accounts" className="mt-3 inline-block text-sm font-semibold text-blue-700">Back to social accounts</Link></main>;
 const setup=describeWhatsAppSetup(process.env);
 const {error:storageError}=await supabase.from("brandmind_whatsapp_connections").select("id",{count:"exact",head:true}).limit(1);
 const storageAvailable=!storageError;
 // Only report an actual connected number when the provider-verified record exists.
 // The lookup is scoped by brand and authenticated RLS; never infer a
 // connection from a successful Meta test message or webhook handshake.
 const {data:connectionRows,error:connectionError}=brand&&storageAvailable
  ?await supabase.from("brandmind_whatsapp_connections")
    .select("id,display_phone_number,status,verified_at")
    .eq("brand_id",brand.id).order("created_at",{ascending:false}).limit(20)
  :{data:[],error:null};
 const verifiedConnections=(connectionRows??[]).filter(item=>item.status==="connected"&&item.verified_at);
 return <main className="min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
   <div className="mx-auto max-w-4xl space-y-5">
    <header className="border-b border-slate-200 pb-4">
     <Link href="/dashboard/crm" className="text-xs font-semibold text-blue-700">← Leads</Link>
     <h1 className="mt-2 text-2xl font-semibold">WhatsApp Business setup</h1>
     <p className="mt-2 text-sm text-slate-700">Connect a WhatsApp Business Account to your selected brand. You approve access securely through Meta; BrandMind handles the technical integration.</p>
    </header>
    {!brand?<p className="rounded-md border border-slate-200 bg-white p-5 text-sm">Create a brand first.</p>:<>
      <section className="rounded-md border border-slate-200 bg-white p-5">
       <h2 className="font-semibold">Selected brand: {brand.name}</h2>
       <p className="mt-2 text-sm text-slate-700">Connect the business account you manage. Your existing number is not changed by viewing this page.</p>
       <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm" role="status">
        <p className="font-semibold">{connectionError?"Connection status unavailable":verifiedConnections.length?`${verifiedConnections.length} verified WhatsApp number${verifiedConnections.length===1?"":"s"}`:"No verified WhatsApp business number connected"}</p>
        {verifiedConnections.length>0?<ul className="mt-2 space-y-1 text-slate-700">{verifiedConnections.map(item=><li key={item.id}>{item.display_phone_number||"Verified business number"} — Connected to {brand.name}</li>)}</ul>:<p className="mt-1 text-slate-600">A successful Meta API test does not connect a business number to BrandMind. Customer messaging stays disabled until approved and tested.</p>}
       </div>
       <Link href={"/dashboard/crm/whatsapp/inbox?brand="+encodeURIComponent(brand.id)}
        className="mt-3 inline-block rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-blue-800">
         View inbox readiness
       </Link>
       {brands.length>1&&<nav aria-label="Choose brand" className="mt-3 flex flex-wrap gap-2">{brands.map(item=>
        <Link key={item.id} href={"/dashboard/crm/whatsapp?brand="+encodeURIComponent(item.id)}
          className={"rounded-md border px-3 py-2 text-xs "+(brand.id===item.id?"bg-blue-50 border-blue-300":"bg-white border-slate-300")}>{item.name}</Link>)}</nav>}
      </section>
      <details className="rounded-md border border-slate-200 bg-white p-5">
       <summary className="cursor-pointer font-semibold">Technical readiness (administrator diagnostics)</summary>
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
      </details>
      <section className="rounded-md border border-slate-200 bg-white p-5">
       <h2 className="font-semibold">Connect WhatsApp Business</h2>
       <p className="mt-2 text-sm text-slate-700">Select Connect and approve access in Meta’s secure window. Customers do not need to configure webhooks or developer credentials.</p>
       <div className="mt-3">{setup.embeddedSignupAvailable&&storageAvailable
        ?<WhatsAppEmbeddedSignupButton brandId={brand.id}/>
        :<p className="text-sm text-slate-700">Connection is not active yet. The required Meta business settings and inbox database must be verified first. Your existing WhatsApp number is unaffected.</p>}</div>
       <details className="mt-5 rounded-md border border-slate-200 p-3 text-sm text-slate-700"><summary className="cursor-pointer font-semibold">What happens after approval?</summary><p className="mt-2">BrandMind verifies the business-number mapping, secure inbox delivery and permitted messaging before enabling live customer conversations. Some businesses may need additional Meta approval.</p></details>
      </section>
    </>}
   </div>
 </main>;
}
