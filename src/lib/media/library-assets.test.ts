import {describe,it,expect} from "vitest";
import {libraryAssets} from "./library-assets";
const origin="https://example.supabase.co",brand="brand-1",root=origin+"/storage/v1/object/public/brandmind-media/";
describe("brand media library",()=>{
 it("returns same-brand publishing assets only",()=>{const good=root+brand+"/user-1/photo.png";expect(libraryAssets([{media_urls:[good,good,root+"brand-2/user-1/private.png","https://elsewhere.example/photo.png",good+"?x=1"]}],brand,origin)).toEqual([{url:good,name:"photo.png",mime:"image/png"}])});
 it("rejects non-media and nested encoded paths",()=>{expect(libraryAssets([{media_urls:[root+brand+"/user-1/a.svg",root+brand+"/user-1/a%2Fb.png",root+brand+"/../brand-2/user-1/a.png"]}],brand,origin)).toEqual([])});
 it("bounds unique results and handles malformed data",()=>{expect(libraryAssets([{media_urls:null},{media_urls:Array.from({length:45},(_,i)=>root+brand+"/user-1/"+i+".jpg")}],brand,origin)).toHaveLength(40);expect(libraryAssets([],brand,"invalid")).toEqual([])});
});
