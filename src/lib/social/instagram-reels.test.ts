import { describe, expect, it } from "vitest";
import { isInstagramReelUrl, validateInstagramReelSelection, buildInstagramReelParams } from "./instagram-reels";
import { validatePublishingPreflight } from "./publishing-preflight";

const video="https://cdn.example.com/assets/reel.mp4?token=private";
const image="https://cdn.example.com/assets/photo.jpg";
const preflight=(mediaUrls:string[])=>validatePublishingPreflight({platform:"instagram",caption:"An original reel",mediaUrls});

describe("Instagram Reels pilot stays safe until certification",()=>{
  it("accepts only a single HTTPS MP4 with no embedded credentials",()=>{
    expect(isInstagramReelUrl(video)).toBe(true);
    expect(isInstagramReelUrl("http://cdn.example.com/video.mp4")).toBe(false);
    expect(isInstagramReelUrl("https://user:pass@cdn.example.com/video.mp4")).toBe(false);
    expect(validateInstagramReelSelection([video,image],true)).toMatchObject({valid:false,code:"INSTAGRAM_REEL_SINGLE_VIDEO"});
    expect(validateInstagramReelSelection(["https://cdn.example.com/clip.mov"],true)).toMatchObject({valid:false,code:"INSTAGRAM_REEL_MP4_REQUIRED"});
  });
  it("does not enable Reels unless the pilot flag is true",()=>{
    const previous=process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED;
    delete process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED;
    try{
      expect(preflight([video])).toMatchObject({valid:false,code:"INSTAGRAM_REELS_NOT_CERTIFIED"});
      expect(preflight([image])).toEqual({valid:true});
      expect(preflight([image,image])).toEqual({valid:true});
    }finally{
      if(previous===undefined)delete process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED;
      else process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED=previous;
    }
  });
  it("accepts a single reel after explicit pilot opt-in, not mixed-media batches",()=>{
    const previous=process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED;
    process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED="true";
    try{
      expect(preflight([video])).toEqual({valid:true});
      expect(preflight([video,image])).toMatchObject({valid:false,code:"INSTAGRAM_REEL_SINGLE_VIDEO"});
      expect(preflight(["https://cdn.example.com/clip.mov"])).toMatchObject({valid:false,code:"INSTAGRAM_REEL_MP4_REQUIRED"});
    }finally{
      if(previous===undefined)delete process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED;
      else process.env.INSTAGRAM_REELS_PUBLISHING_ENABLED=previous;
    }
  });
  it("builds a media type REELS container, not an image container",()=>{
    const params=buildInstagramReelParams("token",video,"Caption");
    expect(params.get("media_type")).toBe("REELS");
    expect(params.get("video_url")).toBe(video);
    expect(params.get("image_url")).toBe(null);
    expect(params.get("caption")).toBe("Caption");
  });
});
