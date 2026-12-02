import { describe, expect, it, vi } from "vitest";
import { acceptedPostLink,verifyProviderReceipt } from "./provider-receipt-verification";

function mockJson(status:number, payload:unknown) {
  return vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(payload), {
    status,headers:{"content-type":"application/json"},
  }));
}
const mapleDid="did:plc:r6qu54l6neyjo63662gjthxq";
const maplePost="at://"+mapleDid+"/app.bsky.feed.post/3mxsrwpioip22";
describe("provider receipts must not imply public visibility",()=>{
  it("confirms an actually publicly retrievable Bluesky record and author",async()=>{
    const mock=mockJson(200,{thread:{post:{
      uri:maplePost,author:{did:mapleDid,handle:"maplecommunities.bsky.social"},
    }}});
    const v=await verifyProviderReceipt(maplePost,{platform:"bluesky",providerAccountId:mapleDid},{
      fetchImpl:mock as unknown as typeof fetch,
    });
    expect(v).toMatchObject({state:"public_visible",providerIdentity:"maplecommunities.bsky.social"});
    expect(mock).toHaveBeenCalledOnce();
  });
  it("records Bluesky NotFound without automatically reposting",async()=>{
    const mock=mockJson(400,{error:"NotFound",message:"Post not found"});
    const v=await verifyProviderReceipt(maplePost,{platform:"bluesky",providerAccountId:mapleDid},{
      fetchImpl:mock as unknown as typeof fetch,
    });
    expect(v).toMatchObject({state:"not_found",responseStatus:400});
  });
  it("rejects mismatched Bluesky DID before making a request",async()=>{
    const mock=mockJson(200,{});
    const v=await verifyProviderReceipt(maplePost,{platform:"bluesky",providerAccountId:"did:plc:different"},{
      fetchImpl:mock as unknown as typeof fetch,
    });
    expect(v.state).toBe("unverified");
    expect(mock).not.toHaveBeenCalled();
  });
  it("only checks Facebook posts with matching Page ID",async()=>{
    const mock=mockJson(200,{id:"629578050248740_122223809420932390",
      permalink_url:"https://www.facebook.com/629578050248740/posts/122223809420932390"});
    const v=await verifyProviderReceipt("629578050248740_122223809420932390",{
      platform:"facebook",providerAccountId:"629578050248740",accessToken:"secret",
    },{fetchImpl:mock as unknown as typeof fetch});
    expect(v).toMatchObject({state:"provider_found"});
    expect(v.providerPermalink).toContain("facebook.com/");
    const options=mock.mock.calls[0]?.[1] as RequestInit;
    expect((options.headers as Record<string,string>).Authorization).toBe("Bearer secret");
    expect(String(mock.mock.calls[0]?.[0])).not.toContain("secret");
    const mismatch=await verifyProviderReceipt("629578050248740_122223809420932390",{
      platform:"facebook",providerAccountId:"different",accessToken:"secret",
    },{fetchImpl:mock as unknown as typeof fetch});
    expect(mismatch.state).toBe("unverified");
    expect(mock).toHaveBeenCalledOnce();
  });
  it("reveals actual Instagram username independently of a stale account display name",async()=>{
    const mock=mockJson(200,{id:"18105485050995709",username:"specialminds2",
      permalink:"https://www.instagram.com/p/example/"});
    const v=await verifyProviderReceipt("18105485050995709",{
      platform:"instagram",providerAccountId:"17841431850293007",accessToken:"secret",
      connectionMethod:"facebook_login",
    },{fetchImpl:mock as unknown as typeof fetch});
    expect(v).toMatchObject({state:"provider_found",providerIdentity:"specialminds2",
      providerPermalink:"https://www.instagram.com/p/example/"});
  });
  it("does not treat Meta 404 or 400 as proof the post was deleted",async()=>{
    for (const status of [400,403,404]){
      const mock=mockJson(status,{error:{code:100,message:"No access"}});
      const v=await verifyProviderReceipt("18105485050995709",{
        platform:"instagram",providerAccountId:"17841431850293007",accessToken:"secret",
      },{fetchImpl:mock as unknown as typeof fetch});
      expect(v.state).toBe("unverified");
    }
  });
  it("does not call restricted LinkedIn readers without the read scope",async()=>{
    const mock=mockJson(200,{id:"urn:li:share:7523300454710255617",lifecycleState:"PUBLISHED"});
    const v=await verifyProviderReceipt("urn:li:share:7523300454710255617",{
      platform:"linkedin",providerAccountId:"YYD73D96Xh",accessToken:"secret",scopes:["w_member_social"],
    },{fetchImpl:mock as unknown as typeof fetch});
    expect(v.state).toBe("unverified");
    expect(mock).not.toHaveBeenCalled();
  });
  it("blocks a provider-supplied malicious permalink",async()=>{
    const mock=mockJson(200,{id:"18105485050995709",username:"specialminds2",
      permalink:"https://instagram.com.evil.test/p/123"});
    const v=await verifyProviderReceipt("18105485050995709",{
      platform:"instagram",providerAccountId:"17841431850293007",accessToken:"secret",
    },{fetchImpl:mock as unknown as typeof fetch});
    expect(v.providerPermalink).toBeNull();
  });
  it("builds deterministic post URLs for YouTube and Pinterest receipts", () => {
    expect(acceptedPostLink("youtube", "dQw4w9WgXcQ", "UC123")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(acceptedPostLink("pinterest", "987654321", "board-1")).toBe("https://www.pinterest.com/pin/987654321/");
  });
  it("verifies Threads and YouTube receipts without mutating posts", async () => {
    const threadsMock = mockJson(200, {
      id: "1789000111222",
      username: "brandmind",
      permalink: "https://www.threads.com/@brandmind/post/C123",
    });
    const threadsResult = await verifyProviderReceipt("1789000111222", {
      platform: "threads",
      providerAccountId: "260000",
      accessToken: "th-token",
    }, { fetchImpl: threadsMock as unknown as typeof fetch });
    expect(threadsResult).toMatchObject({
      state: "provider_found",
      providerIdentity: "brandmind",
      providerPermalink: "https://www.threads.com/@brandmind/post/C123",
    });

    const ytMock = mockJson(200, {
      items: [{
        id: "dQw4w9WgXcQ",
        snippet: { channelId: "UC1234567890123456789012", channelTitle: "Brand Channel" },
        status: { privacyStatus: "public" },
      }],
    });
    const ytResult = await verifyProviderReceipt("dQw4w9WgXcQ", {
      platform: "youtube",
      providerAccountId: "UC1234567890123456789012",
      accessToken: "yt-token",
    }, { fetchImpl: ytMock as unknown as typeof fetch });
    expect(ytResult).toMatchObject({
      state: "public_visible",
      providerIdentity: "Brand Channel",
      providerPermalink: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
  });
});
