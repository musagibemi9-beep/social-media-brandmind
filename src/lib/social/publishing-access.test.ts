import { describe, expect, it } from "vitest";
import { getPublishingAccessSummary as check } from "./publishing-access";

describe("provider access reporting is evidence-based", () => {
  it("blocks disconnected and archived credentials regardless of scopes", () => {
    expect(check({platform:"facebook",status:"expired",scopes:["pages_manage_posts"]}).state).toBe("needs_connection");
    expect(check({platform:"facebook",status:"connected",scopes:["pages_manage_posts"],metadata:{brandmindArchived:true}}).state).toBe("needs_connection");
  });
  it("recognizes direct and Facebook-based Instagram scopes separately", () => {
    expect(check({platform:"instagram",status:"connected",scopes:["instagram_business_content_publish"],metadata:{connectionMethod:"instagram_login"}}).state).toBe("connected");
    expect(check({platform:"instagram",status:"connected",scopes:["instagram_content_publish"],metadata:{connectionMethod:"instagram_login"}}).state).toBe("permission_required");
    expect(check({platform:"instagram",status:"connected",scopes:["instagram_content_publish"],metadata:{connectionMethod:"facebook_login"}}).state).toBe("connected");
  });
  it("checks member versus organization LinkedIn scope", () => {
    expect(check({platform:"linkedin",status:"connected",scopes:["w_member_social"],metadata:{authorUrn:"urn:li:person:a"}}).state).toBe("connected");
    expect(check({platform:"linkedin",status:"connected",scopes:["w_member_social"],metadata:{authorUrn:"urn:li:organization:a"}}).state).toBe("permission_required");
  });
  it("does not claim X image support from tweet.write alone", () => {
    const result=check({platform:"x",status:"connected",scopes:["tweet.write"]});
    expect(result).toMatchObject({state:"permission_required",missingScopes:["media.write"]});
  });
  it("reports absent scope metadata as unverified, never as live-certified", () => {
    expect(check({platform:"facebook",status:"connected",scopes:[]}).state).toBe("unverified");
    expect(check({platform:"bluesky",status:"connected",scopes:["atproto"]}).state).toBe("unverified");
  });
});
