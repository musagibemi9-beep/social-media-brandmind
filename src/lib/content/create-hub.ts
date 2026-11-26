/** Shared, read-only projection of existing Plan Studio boards. */
export type HubIdea={boardId:string;boardName:string;id:string;title:string;body:string;status:string;tags:string[];draftId:string|null};
const record=(v:unknown):Record<string,unknown>|null=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const str=(v:unknown,max:number)=>typeof v==="string"?v.slice(0,max):"";
export function hubIdeas(value:unknown):HubIdea[]{
 const out:HubIdea[]=[];
 if(!Array.isArray(value))return out;
 for(const raw of value.slice(0,100)){
  const b=record(raw);if(!b||typeof b.id!=="string"||!b.id||!Array.isArray(b.cards))continue;
  for(const item of b.cards.slice(0,2500)){
   if(out.length>=2500)return out;
   const c=record(item);if(!c||typeof c.id!=="string"||!c.id||(c.objectType!==undefined&&c.objectType!==null&&c.objectType!=="idea"&&c.objectType!=="sticky"))continue;
   out.push({boardId:b.id,boardName:str(b.name,160)||"Board",id:c.id,title:str(c.title,180)||"Untitled idea",body:str(c.body,4000),status:str(c.status,80)||"Idea",tags:Array.isArray(c.tags)?c.tags.filter((t):t is string=>typeof t==="string").slice(0,20).map(t=>t.slice(0,80)):[],draftId:typeof c.contentItemId==="string"?c.contentItemId:null});
  }
 }
 return out;
}
export const POST_TEMPLATES=[
 {id:"education",name:"Teach something useful",category:"Education",body:"[Introduce a useful insight]\n\n[Explain it in simple terms]\n\n[Give your audience one practical next step]"},
 {id:"product",name:"Product or service spotlight",category:"Promotion",body:"[Introduce the product or service]\n\n[Explain the problem it solves]\n\n[Share a clear benefit and call to action]"},
 {id:"story",name:"Behind the scenes",category:"Storytelling",body:"[Introduce the moment]\n\n[Explain what happened and why it matters]\n\n[Invite your audience into the story]"},
 {id:"question",name:"Community question",category:"Engagement",body:"[Introduce a relevant topic]\n\n[Ask a specific, open question]\n\n[Invite thoughtful responses]"},
 {id:"impact",name:"Impact update",category:"Storytelling",body:"[Describe the activity]\n\n[Add verified results or evidence]\n\n[Explain the significance and next steps]"},
 {id:"announcement",name:"Announcement",category:"Promotion",body:"[State what is new]\n\n[Explain who it is for and when it happens]\n\n[Add the appropriate next step]"}
] as const;
export function publicSourceUrl(value:unknown){if(typeof value!=="string"||value.length>2048)return null;try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null}catch{return null}}
export function findHubIdea(value:unknown,boardId:string,ideaId:string){return hubIdeas(value).find(x=>x.boardId===boardId&&x.id===ideaId)??null}
