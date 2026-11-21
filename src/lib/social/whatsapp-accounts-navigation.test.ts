import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {join} from "node:path";
describe("WhatsApp Business accounts launch path",()=>{
 it("is a real business authorization route, never the integration request handler",()=>{
   const source=readFileSync(join(process.cwd(),"src/app/dashboard/social-accounts/social-accounts-control.tsx"),"utf8");
   expect(source).toContain('category: "Messaging & CRM", live: true');
   expect(source).toContain('/dashboard/crm/whatsapp?brand=');
   expect(source).toContain('network.id === "whatsapp_business" ? "Connect"');
 });
});