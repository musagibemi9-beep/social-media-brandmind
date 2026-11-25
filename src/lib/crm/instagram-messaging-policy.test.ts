import {describe,it,expect} from "vitest";
import {INSTAGRAM_MESSAGE_SCOPES,instagramMessagingPageId,matchesInstagramPage} from "./instagram-messaging-policy";
const valid={platform:"instagram",status:"connected",provider_account_id:"123456",scopes:[...INSTAGRAM_MESSAGE_SCOPES],metadata:{provider:"meta",connectionMethod:"facebook_login",facebookPageId:"987654"}};
describe("Instagram read permissions",()=>{
 it("accepts only Facebook-linked, authorized professional accounts",()=>{expect(instagramMessagingPageId(valid)).toBe("987654");expect(instagramMessagingPageId({...valid,metadata:{provider:"meta-instagram-login",connectionMethod:"instagram_login"}})).toBeNull();expect(instagramMessagingPageId({...valid,scopes:["instagram_basic","instagram_content_publish"]})).toBeNull()});
 it("rejects archived or expired accounts",()=>{expect(instagramMessagingPageId({...valid,metadata:{...valid.metadata,brandmindArchived:true}})).toBeNull();expect(instagramMessagingPageId({...valid,token_expires_at:"2000-01-01"})).toBeNull()});
 it("requires exact live page and Instagram mapping",()=>{expect(matchesInstagramPage({id:"987654",instagram_business_account:{id:"123456"}},"987654","123456")).toBe(true);expect(matchesInstagramPage({id:"987654",instagram_business_account:{id:"999999"}},"987654","123456")).toBe(false);expect(matchesInstagramPage({id:"111111",instagram_business_account:{id:"123456"}},"987654","123456")).toBe(false)});
});
