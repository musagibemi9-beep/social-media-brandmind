import { describe, expect, it } from "vitest";
import { buildLinkedInPostPayload, buildXPostPayload, buildBlueskyPostRecord,
  buildFacebookSinglePhotoParams, buildFacebookMultiPhotoFeedParams,
  buildInstagramImageContainerParams } from "./provider-payloads";
describe("five provider request contracts (offline, no publishing)", () => {
  it("LinkedIn uses image URNs for single and multi-image organic posts", () => {
    const one=buildLinkedInPostPayload({author:"urn:li:person:42",caption:"Hello",imageUrns:["urn:li:image:1"],altText:"Photo"});
    expect(one).toMatchObject({commentary:"Hello",content:{media:{id:"urn:li:image:1",altText:"Photo"}}});
    const multi=buildLinkedInPostPayload({author:"urn:li:organization:42",caption:"Hi",imageUrns:["urn:li:image:1","urn:li:image:2"],altText:"Album"});
    expect(multi).toMatchObject({content:{multiImage:{images:[{id:"urn:li:image:1"},{id:"urn:li:image:2"}],altText:"Album"}}});
    expect(buildLinkedInPostPayload({author:"urn:li:person:42",caption:"text",imageUrns:[],altText:""})).not.toHaveProperty("content");
  });
  it("X uses v2 text and media_ids, without a media field for text-only posts", () => {
    expect(buildXPostPayload("Example",[])).toEqual({text:"Example"});
    expect(buildXPostPayload("Example",["100","101"])).toEqual({text:"Example",media:{media_ids:["100","101"]}});
  });
  it("Bluesky embeds uploaded blobs and preserves the timestamp and alt text", () => {
    const time="2026-11-03T00:00:00.000Z";
    expect(buildBlueskyPostRecord("Hello",[],time)).toEqual({$type:"app.bsky.feed.post",text:"Hello",createdAt:time});
    const image={ref:{$link:"baf-test"},mimeType:"image/jpeg"};
    expect(buildBlueskyPostRecord("Hello",[{alt:"Graphic",image}],time)).toMatchObject({embed:{$type:"app.bsky.embed.images",images:[{alt:"Graphic",image}]}});
  });
  it("Facebook photo and multi-photo requests keep image IDs and message", () => {
    expect(buildFacebookSinglePhotoParams("token","https://cdn.example/a.jpg","caption").get("caption")).toBe("caption");
    const params=buildFacebookMultiPhotoFeedParams("token","caption",["pic-1","pic-2"]);
    expect(params.get("message")).toBe("caption");
    expect(params.getAll("attached_media").map(value=>JSON.parse(value))).toEqual([{media_fbid:"pic-1"},{media_fbid:"pic-2"}]);
  });
  it("Instagram carousel children set is_carousel_item=true; single image does not", () => {
    const single=buildInstagramImageContainerParams({imageUrl:"https://cdn.example/a.jpg",caption:"Caption",token:"token"});
    expect(single.get("is_carousel_item")).toBe(null);
    expect(single.get("caption")).toBe("Caption");
    const child=buildInstagramImageContainerParams({imageUrl:"https://cdn.example/b.jpg",token:"token",isCarouselItem:true});
    expect(child.get("is_carousel_item")).toBe("true");
    expect(child.has("caption")).toBe(false);
  });
});
