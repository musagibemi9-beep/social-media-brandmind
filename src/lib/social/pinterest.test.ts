import { describe, expect, it } from "vitest";
import { PINTEREST_SCOPES, pinterestBasicAuthorization, parsePinterestGrantedScopes,
  isPinterestBoardId, parsePinterestBoardList, buildPinterestImagePin } from "./pinterest";

describe("Pinterest integration helpers", () => {
  it("requests explicit board and Pin scopes", () => {
    expect(PINTEREST_SCOPES).toContain("pins:write");
    expect(PINTEREST_SCOPES).toContain("boards:read");
    expect(parsePinterestGrantedScopes("boards:read,pins:write user_accounts:read"))
      .toEqual(["boards:read","pins:write","user_accounts:read"]);
    expect(pinterestBasicAuthorization("client","secret")).toBe("Basic Y2xpZW50OnNlY3JldA==");
  });
  it("validates boards and filters malformed entries", () => {
    expect(isPinterestBoardId("12345678")).toBe(true);
    expect(isPinterestBoardId("../admin")).toBe(false);
    expect(parsePinterestBoardList({items:[{id:"123",name:"Portfolio"},{id:"bad",name:"Invalid"}],bookmark:"cursor"}))
      .toEqual({items:[{id:"123",name:"Portfolio"}],bookmark:"cursor"});
  });
  it("generates image Pin payloads only for valid boards and URLs", () => {
    expect(buildPinterestImagePin({boardId:"123",title:"New work",description:"Portfolio photo",imageUrl:"https://example.com/photo.jpg"}))
      .toMatchObject({board_id:"123",media_source:{source_type:"image_url",is_standard:true}});
    expect(()=>buildPinterestImagePin({boardId:"",title:"Title",description:"Desc",imageUrl:"https://example.com/a.jpg"})).toThrow();
    expect(()=>buildPinterestImagePin({boardId:"123",title:"Title",description:"Desc",imageUrl:"http://example.com/a.jpg"})).toThrow();
    expect(()=>buildPinterestImagePin({boardId:"123",title:"Title",description:"Desc",imageUrl:"https://example.com/a.mp4"})).toThrow();
  });
});
