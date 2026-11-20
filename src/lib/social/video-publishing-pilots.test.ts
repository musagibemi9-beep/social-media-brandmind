import {describe,it,expect} from "vitest";
import {enabledVideoPilot,isMp4Video,validateVideoPilot,facebookVideoParams,threadsVideoParams,linkedInVideoPost} from "./video-publishing-pilots";
const video="https://cdn.example.com/film.mp4?signature=abc";
describe("safe video pilot contracts",()=>{
 it("gates every network until certified",()=>{
  for(const network of ["facebook","threads","linkedin","tiktok"] as const){
   expect(validateVideoPilot(network,[video],false)).toMatchObject({valid:false,code:network.toUpperCase()+"_VIDEO_NOT_CERTIFIED"});
   expect(validateVideoPilot(network,[video],true)).toEqual({valid:true});
   expect(validateVideoPilot(network,[video,"https://cdn.example.com/image.jpg"],true).valid).toBe(false);
  }
 });
 it("does not trust remote or wrong format URLs",()=>{
  expect(isMp4Video(video)).toBe(true);expect(isMp4Video("http://cdn.example.com/x.mp4")).toBe(false);expect(isMp4Video("https://cdn.example.com/x.mov")).toBe(false);
 });
 it("requires explicit environment flags",()=>{
  expect(enabledVideoPilot("tiktok",{})).toBe(false);
  expect(enabledVideoPilot("tiktok",{TIKTOK_VIDEO_PUBLISHING_ENABLED:"true"})).toBe(true);
 });
 it("constructs video rather than image provider payloads",()=>{
  expect(facebookVideoParams("token",video,"Hi","Title").get("file_url")).toBe(video);
  expect(threadsVideoParams(video,"Hi","Title").get("media_type")).toBe("VIDEO");
  expect(linkedInVideoPost("urn:li:person:123","Hi","urn:li:video:abc","Video").content.media.id).toBe("urn:li:video:abc");
 });
});
