import {describe,it,expect} from "vitest";
import {MESSENGER_SCOPES,messengerMissingScopes,messengerAccountEligible,validMessengerConversationId,verifiedConversation} from "./messenger-policy";
const valid={platform:"facebook",status:"connected",provider_account_id:"123456",scopes:[...MESSENGER_SCOPES],metadata:{provider:"meta",pageId:"123456"}};
describe("Messenger read gate",()=>{
 it("rejects publishing-only permissions",()=>{expect(messengerMissingScopes(["pages_read_engagement","pages_manage_posts"])).toContain("pages_messaging");expect(messengerAccountEligible({...valid,scopes:[]})).toBe(false)});
 it("rejects mismatched or archived accounts",()=>{expect(messengerAccountEligible({...valid,metadata:{provider:"meta",pageId:"999999"}})).toBe(false);expect(messengerAccountEligible({...valid,metadata:{...valid.metadata,brandmindArchived:true}})).toBe(false);expect(messengerAccountEligible({...valid,status:"revoked"})).toBe(false);expect(messengerAccountEligible(valid)).toBe(true)});
 it("checks conversation membership",()=>{expect(validMessengerConversationId("../other")).toBe(false);expect(verifiedConversation([{id:"first"}],"other")).toBeNull()});
});
