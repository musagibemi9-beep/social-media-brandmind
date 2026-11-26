import {describe,it,expect} from "vitest";
import {normalizeReplies} from "./reply-templates";
describe("personal reply templates",()=>{
 it("trims, validates and deduplicates",()=>{expect(normalizeReplies([{id:"ok",title:" Title ",body:" Reply "},{id:"ok",title:"Dup",body:"Dup"},{id:"bad/id",title:"No",body:"No"},null])).toEqual([{id:"ok",title:"Title",body:"Reply"}]);});
 it("bounds count and text lengths",()=>{const rows=normalizeReplies(Array.from({length:12},(_,i)=>({id:String(i),title:"a".repeat(100),body:"b".repeat(500)})));expect(rows).toHaveLength(8);expect(rows[0].title).toHaveLength(80);expect(rows[0].body).toHaveLength(300);});
 it("rejects malformed preference records",()=>{expect(normalizeReplies({id:"1"})).toEqual([]);expect(normalizeReplies([{id:"a",title:"",body:"B"}])).toEqual([]);});
});
