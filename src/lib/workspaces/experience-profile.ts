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

/** Goals are optional presentation preferences; no permission or entitlement decisions. */
export const PROFILE_GOALS=[
 {key:"audience",label:"Increase my following",tools:["Insights","Publish","Create"],action:"Review audience performance",href:"/dashboard/analytics"},
 {key:"engagement",label:"Increase engagement",tools:["Community","Insights","Create"],action:"Review post engagement",href:"/dashboard/community"},
 {key:"sales",label:"Generate leads and sales",tools:["CRM","Inbox","Brand Intelligence"],action:"Review customer opportunities",href:"/dashboard/crm"},
 {key:"brands",label:"Manage multiple brands",tools:["Brands","Plan Studio","Publish"],action:"Organize brands",href:"/dashboard/brands"},
 {key:"creative",label:"Create better content",tools:["Design Studio","Create","Plan Studio"],action:"Explore content ideas",href:"/dashboard/create"},
 {key:"automation",label:"Save time through automation",tools:["AI Agents","Publish","Integrations"],action:"Review authorized AI connections",href:"/dashboard/agents"},
 {key:"visibility",label:"Improve brand visibility",tools:["Brand Intelligence","Create","Insights"],action:"Review brand knowledge",href:"/dashboard/intelligence"},
 {key:"connect",label:"Connect apps and AI tools",tools:["Integrations","AI Agents","Developer settings"],action:"Explore integrations",href:"/dashboard/integrations"}
] as const;
export function profileGoals(value:unknown){
 const values=Array.isArray(value)?value:[];
 return PROFILE_GOALS.filter(g=>values.includes(g.key)).map(g=>g.key);
}
const roleNavigation:Record<ProfileRole,readonly string[]>={
 creator:["Create","Design Studio","Publish","Insights","Community"],
 owner:["Create","Publish","Inbox","CRM","Insights"],
 team:["Plan Studio","Create","Publish","Insights","Brand Intelligence"],
 freelancer:["Create","Design Studio","Plan Studio","Publish","Brands"],
 agency:["Brands","Plan Studio","Publish","Insights","CRM"],
 nonprofit:["Create","Plan Studio","Publish","Community","Insights"],
 developer:["Integrations","Developer settings","AI Agents","Usage & extensions","Brands"],
 other:["Create","Publish","Inbox","Insights"]
};
export function focusLabels(role:unknown,goals:unknown):string[]{
 const selected=profileGoals(goals);
 const baseline=roleNavigation[profileRole(role)??"other"];
 // Give each chosen objective its first relevant tool before adding secondary suggestions.
 const selectedGoals=PROFILE_GOALS.filter(g=>selected.includes(g.key));
 return [...new Set([...selectedGoals.map(g=>g.tools[0]),...baseline,...selectedGoals.flatMap(g=>g.tools)])].slice(0,5);
}
export function focusedNavigation<T extends {label:string}>(items:readonly T[],role:unknown,goals:unknown):T[]{
 const byLabel=new Map(items.map(item=>[item.label,item]));
 return ["Home",...focusLabels(role,goals),"All tools"].flatMap(label=>{const item=byLabel.get(label);return item?[item]:[]});
}
export function goalRecommendations(goals:unknown){const selected=profileGoals(goals);return PROFILE_GOALS.filter(g=>selected.includes(g.key));}

/** Experience preference only; never use this as an authorization check. */
export const ONBOARDING_STEPS=["role","tools","count","channels","goals"] as const;
export function firstRunStep(meta:Record<string,unknown>,hasBrand:boolean):string|null{
 if(hasBrand)return null;
 const hasSegment=meta.arstar_onboarding_segment==="personal"||meta.arstar_onboarding_segment==="business";
 if(!hasSegment)return "welcome";
 if(meta.arstar_onboarding_complete===true)return null;
 return ONBOARDING_STEPS.find(step=>step===meta.arstar_onboarding_step)??"role";
}
