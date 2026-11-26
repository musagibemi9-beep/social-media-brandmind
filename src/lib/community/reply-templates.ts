export type ReplyTemplate={id:string;title:string;body:string};
export const DEFAULT_REPLIES:readonly ReplyTemplate[]=[
 {id:"thanks",title:"Thank you",body:"Thank you for taking the time to share your feedback. We appreciate hearing from you."},
 {id:"clarify",title:"Ask for clarification",body:"Thank you for reaching out. Could you tell us a little more about what you need? Please avoid sharing personal details publicly."},
 {id:"support",title:"Support request",body:"Thank you for letting us know. Please use our official support channel so we can review your concern."}
];
export function normalizeReplies(value:unknown):ReplyTemplate[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>(),out:ReplyTemplate[]=[];
 for(const item of value.slice(0,20)){
  if(!item||typeof item!=="object"||Array.isArray(item))continue;
  const row=item as Record<string,unknown>,id=typeof row.id==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(row.id)?row.id:"";
  const title=typeof row.title==="string"?row.title.trim().slice(0,80):"",body=typeof row.body==="string"?row.body.trim().slice(0,500):"";
  if(!id||!title||!body||seen.has(id))continue;
  seen.add(id);out.push({id,title,body});
 }
 return out;
}
