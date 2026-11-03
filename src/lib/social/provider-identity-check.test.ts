import {describe,it,expect,vi} from "vitest";
import {inspectProviderAccountIdentity as inspect} from "./provider-identity-check";
function fake(payload:unknown,status=200){
  return vi.fn(async (_url: string, _init?: RequestInit)=>new Response(JSON.stringify(payload),{status,headers:{"content-type":"application/json"}}));
}
describe("destination identity checks never create social posts",()=>{
  it("detects an Instagram handle that differs from the stored account label",async()=>{
    const fetcher=fake({id:"17841431850293007",name:"Gibemi Musa",username:"specialminds2"});
    const r=await inspect({platform:"instagram",providerAccountId:"17841431850293007",
      accessToken:"secret",connectionMethod:"facebook_login"},
      {fetchImpl:fetcher as unknown as typeof fetch});
    expect(r).toMatchObject({verified:true,username:"specialminds2",name:"Gibemi Musa"});
    expect(String(fetcher.mock.calls[0]?.[0])).not.toContain("secret");
  });
  it("blocks mismatched account identities even if a profile responds",async()=>{
    const r=await inspect({platform:"facebook",providerAccountId:"expected",accessToken:"secret"},
      {fetchImpl:fake({id:"wrong",name:"Not the connected Page"}) as unknown as typeof fetch});
    expect(r.verified).toBe(false);
  });
  it("uses public, token-free Bluesky profile lookups",async()=>{
    const fetcher=fake({did:"did:plc:maple",handle:"maplecommunities.bsky.social",displayName:"MAPLE"});
    const r=await inspect({platform:"bluesky",providerAccountId:"did:plc:maple"},
      {fetchImpl:fetcher as unknown as typeof fetch});
    expect(r).toMatchObject({verified:true,username:"maplecommunities.bsky.social"});
  });
  it("does not perform any request without a Meta token",async()=>{
    const fetcher=fake({});
    const r=await inspect({platform:"instagram",providerAccountId:"178",accessToken:null},
      {fetchImpl:fetcher as unknown as typeof fetch});
    expect(r.verified).toBe(false);expect(fetcher).not.toHaveBeenCalled();
  });
});
