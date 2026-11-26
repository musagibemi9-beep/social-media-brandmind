/** Preference data only: never use these values for access, role or commercial authorization. */
export const PROFILE_ROLES=[{key:"creator",label:"Content creator"},{key:"owner",label:"Business owner"},{key:"team",label:"Marketing team"},{key:"freelancer",label:"Freelancer / consultant"},{key:"agency",label:"Marketing agency"},{key:"nonprofit",label:"Nonprofit"},{key:"developer",label:"Developer"},{key:"other",label:"Other"}] as const;
export const PROFILE_TOOLS=[{key:"direct",label:"Post directly"},{key:"meta",label:"Meta Business Suite"},{key:"management",label:"Social management software"},{key:"specific",label:"Platform-specific tools"},{key:"ai",label:"AI tools"},{key:"other",label:"Other"}] as const;
export const PROFILE_COUNTS=["1–3","4–6","7–10","11–20","21–50","50+"] as const;
export const PROFILE_CHANNELS=["Instagram","Facebook","LinkedIn","TikTok","YouTube","X","Pinterest","Threads","Bluesky","Mastodon","Substack","Google Business"] as const;
export type ProfileRole=typeof PROFILE_ROLES[number]["key"];
export function profileRole(value:unknown):ProfileRole|null{return PROFILE_ROLES.find(r=>r.key===value)?.key??null}
export function profilePreferences(form:FormData){
 const role=profileRole(form.get("role")),count=PROFILE_COUNTS.find(c=>c===form.get("count"))??null;
 const tools=PROFILE_TOOLS.filter(t=>form.getAll("tools").includes(t.key)).map(t=>t.key);
 const channels=PROFILE_CHANNELS.filter(c=>form.getAll("channels").includes(c));
 return {arstar_profile_role:role,arstar_profile_tools:tools,arstar_profile_count:count,arstar_profile_channels:channels};
}
const priorities:Record<ProfileRole,readonly string[]>={
 creator:["Design Studio","Plan Studio","Library"],owner:["Brands","Brand Intelligence","CRM"],team:["Plan Studio","Brand Intelligence","Library"],freelancer:["Design Studio","Plan Studio","Brands"],agency:["Brands","Plan Studio","CRM"],nonprofit:["Design Studio","Brand Intelligence","Plan Studio"],developer:["AI Agents","Usage & extensions"],other:[]
};
export function prioritizeTools<T extends {label:string}>(items:readonly T[],role:unknown):T[]{
 const key=profileRole(role),order=key?priorities[key]:[];
 const rank=(label:string)=>{const i=order.indexOf(label);return i<0?order.length:i};
 return [...items].sort((a,b)=>rank(a.label)-rank(b.label));
}
