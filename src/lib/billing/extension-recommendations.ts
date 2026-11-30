import {profileRole,profileGoals,type ProfileRole} from "../workspaces/experience-profile";
/** Optional value discovery only. Does not price, authorize, grant or charge anything. */
export const VALUE_OPTIONS=[
 {key:"aiActions",name:"Additional AI actions",category:"Intelligence",benefit:"Create and revise more content when the included capacity is insufficient."},
 {key:"advancedBrand",name:"Advanced brand research",category:"Intelligence",benefit:"Develop more detailed audience and brand insights."},
 {key:"storageMB",name:"Additional storage",category:"Capacity",benefit:"Keep more media files available."},
 {key:"brands",name:"Additional brands",category:"Capacity",benefit:"Manage more client or organization brands."},
 {key:"socialAccounts",name:"Additional social accounts",category:"Capacity",benefit:"Connect additional accounts when you need more slots."},
 {key:"teamMembers",name:"Additional team members",category:"Capacity",benefit:"Expand collaboration capacity."},
 {key:"teamWorkflows",name:"Team workflows",category:"Automation",benefit:"Coordinate approvals and collaboration."},
 {key:"campaigns",name:"Campaign management",category:"Automation",benefit:"Organize related content and campaign activities."},
 {key:"recurringWorkflows",name:"Recurring workflows",category:"Automation",benefit:"Reduce repetitive tasks through authorized workflows."},
 {key:"bulkDesign",name:"Bulk design",category:"Automation",benefit:"Prepare creative variations more efficiently."},
 {key:"crm",name:"Advanced customer management",category:"Conversion",benefit:"Organize lead and customer follow-up workflows."},
 {key:"customerMessaging",name:"Customer communication workflows",category:"Conversion",benefit:"Support authorized customer communication."},
 {key:"conversionAnalytics",name:"Conversion analytics",category:"Conversion",benefit:"Understand customer and business outcomes."},
 {key:"cloudImports",name:"Additional cloud imports",category:"Connectivity",benefit:"Import selected cloud files beyond the proposed starter allowance."}
] as const;
type OptionKey=typeof VALUE_OPTIONS[number]["key"];
const byRole:Record<ProfileRole,readonly OptionKey[]>={
 creator:["aiActions","storageMB","recurringWorkflows","bulkDesign"],
 owner:["crm","customerMessaging","conversionAnalytics","campaigns"],
 entrepreneur:["crm","campaigns","aiActions","storageMB"],
 team:["teamMembers","teamWorkflows","campaigns","recurringWorkflows"],
 designer:["bulkDesign","aiActions","storageMB","cloudImports"],
 comms:["campaigns","teamWorkflows","advancedBrand","recurringWorkflows"],
 freelancer:["brands","storageMB","bulkDesign","teamWorkflows"],
 agency:["brands","socialAccounts","teamWorkflows","recurringWorkflows"],
 nonprofit:["campaigns","recurringWorkflows","advancedBrand","teamWorkflows"],
 developer:["cloudImports","recurringWorkflows","aiActions"],
 other:[]
};
const byGoal:Record<ReturnType<typeof profileGoals>[number],readonly OptionKey[]>={
 audience:["recurringWorkflows","advancedBrand"],
 engagement:["recurringWorkflows","campaigns"],
 sales:["crm","customerMessaging","conversionAnalytics"],
 brands:["brands","socialAccounts","teamWorkflows"],
 creative:["aiActions","bulkDesign","storageMB"],
 automation:["recurringWorkflows","bulkDesign"],
 visibility:["advancedBrand","campaigns"],
 connect:["cloudImports","recurringWorkflows"]
};
const byWorkflow:Record<string,readonly OptionKey[]>={
 solo:[],
 "small-team":["teamWorkflows","teamMembers"],
 agency:["brands","socialAccounts","teamWorkflows"],
 automated:["recurringWorkflows","campaigns"]
};
export function recommendExtensions(input:{role:unknown;goals:unknown;workflow?:unknown;segment?:unknown;activeKeys?:readonly string[]}){
 const role=profileRole(input.role),goals=profileGoals(input.goals),active=new Set(input.activeKeys??[]);
 const workflow=typeof input.workflow==="string"&&Object.prototype.hasOwnProperty.call(byWorkflow,input.workflow)?byWorkflow[input.workflow]:[];
 const ranked=[...new Set([...goals.flatMap(g=>byGoal[g]),...(role?byRole[role]:[]),...workflow])].filter(key=>!active.has(key));
 return ranked.slice(0,4).flatMap(key=>{const item=VALUE_OPTIONS.find(x=>x.key===key);return item?[item]:[]});
}
