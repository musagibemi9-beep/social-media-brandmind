/** Group posts by Kampala calendar day, newest first. Null dates appear last. */
const zone="Africa/Kampala";
const keyFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"});
function key(value:Date){const p=keyFormatter.formatToParts(value);return ["year","month","day"].map(t=>p.find(x=>x.type===t)?.value??"").join("-");}
export function groupPostsByDay<T>(items:readonly T[],dateOf:(item:T)=>string|null|undefined,now=new Date()){
 const today=key(now);const yesterday=key(new Date(now.getTime()-86400000));
 const groups=new Map<string,{key:string;label:string;items:T[]}>();
 const sorted=items.map(item=>{const raw=dateOf(item);const ms=raw?Date.parse(raw):NaN;return {item,ms};}).sort((a,b)=>(Number.isFinite(b.ms)?b.ms:-Infinity)-(Number.isFinite(a.ms)?a.ms:-Infinity));
 for(const {item,ms} of sorted){const valid=Number.isFinite(ms);const day=valid?key(new Date(ms)):"undated";
 const label=day===today?"Today":day===yesterday?"Yesterday":valid?new Intl.DateTimeFormat("en-GB",{timeZone:zone,day:"numeric",month:"short",year:"numeric"}).format(new Date(ms)):"Earlier · Date unavailable";
 const existing=groups.get(day);if(existing)existing.items.push(item);else groups.set(day,{key:day,label,items:[item]});}
 return [...groups.values()];
}
