import {describe,it,expect} from "vitest";
import {hubIdeas,findHubIdea,publicSourceUrl,POST_TEMPLATES} from "./create-hub";
describe("Create hub projection",()=>{
 it("reads ideas and sticky notes, not decorative canvas objects",()=>{const boards=[{id:"b",name:"Ideas",cards:[{id:"a",title:"Story",body:"Draft",tags:["story",3]},{id:"x",objectType:"shape"},{id:"s",objectType:"sticky",title:"Note"}]}];const r=hubIdeas(boards);expect(r.map(i=>i.id)).toEqual(["a","s"]);expect(r[0].tags).toEqual(["story"]);expect(findHubIdea(boards,"b","a")?.body).toBe("Draft");expect(findHubIdea(boards,"other","a")).toBeNull();});
 it("tolerates malformed saved data",()=>{expect(hubIdeas(null)).toEqual([]);expect(hubIdeas([null,{id:"b",cards:[null,{}]}])).toEqual([])});
 it("accepts only HTTPS source links without credentials",()=>{expect(publicSourceUrl("https://example.org/story")).toBe("https://example.org/story");expect(publicSourceUrl("javascript:alert(1)")).toBeNull();expect(publicSourceUrl("https://user:pass@example.org")).toBeNull();});
 it("has unique editable starter templates",()=>{expect(new Set(POST_TEMPLATES.map(t=>t.id)).size).toBe(POST_TEMPLATES.length);expect(POST_TEMPLATES.every(t=>t.body.includes("["))).toBe(true)});
});
