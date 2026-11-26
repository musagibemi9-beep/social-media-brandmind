/** Approved commercial design; not an active billing or enforcement configuration. */
export const METER_LABELS = {
 aiActions:"External AI actions", publications:"Social publications", canvaImports:"Canva imports",
 driveImports:"Google Drive imports", adobeImports:"Adobe Express imports", designExports:"Design exports",
 campaigns:"Campaigns", reports:"Automated report runs", workflows:"Automated workflows"
} as const;
export type Meter = keyof typeof METER_LABELS;
export type Tier = "free"|"pro"|"plus"|"custom";
type Allowances = Record<Meter,number>;
type Offer = {key:Tier;name:string;purpose:string;monthlyCents:number|null;brands:number|null;storageMB:number|null;allowances:Allowances|null;permissions:string};
export const OFFERS:readonly Offer[]=[
 {key:"free",name:"Free",purpose:"Manage",monthlyCents:0,brands:1,storageMB:100,permissions:"Basic",allowances:{aiActions:50,publications:60,canvaImports:15,driveImports:20,adobeImports:15,designExports:30,campaigns:0,reports:5,workflows:0}},
 {key:"pro",name:"Pro",purpose:"Grow",monthlyCents:999,brands:3,storageMB:10000,permissions:"Full core",allowances:{aiActions:1000,publications:300,canvaImports:150,driveImports:200,adobeImports:150,designExports:300,campaigns:15,reports:50,workflows:5}},
 {key:"plus",name:"Plus",purpose:"Scale",monthlyCents:4999,brands:15,storageMB:40000,permissions:"Extended",allowances:{aiActions:5000,publications:1500,canvaImports:750,driveImports:1000,adobeImports:750,designExports:1500,campaigns:75,reports:250,workflows:30}},
 {key:"custom",name:"Custom",purpose:"Convert",monthlyCents:null,brands:null,storageMB:null,permissions:"Customized",allowances:null}
];
export const AI_PASS={priceCents:99,days:30,additionalActions:200,headline:"Let your AI get more done.",description:"30 days of expanded AI access."} as const;
export const FEATURES={
 brandPull:"free",brandEdit:"free",planBasic:"free",designBasic:"free",manualImport:"free",manualExport:"free",
 connectExternal:"free",basicAnalytics:"free",draft:"free",publish:"free",
 advancedBrand:"pro",advancedPlanning:"pro",campaignCreate:"pro",campaignManage:"pro",brandTemplates:"pro",detailedSocialAnalytics:"free",recurringWorkflow:"pro",
 multiBrandCampaign:"plus",bulkDesign:"plus",websiteAnalytics:"plus",limitedAdAnalytics:"plus",teamWorkflow:"plus",
 crm:"custom",customerEmailDraft:"custom",customerEmailSend:"custom",customerMessaging:"custom",conversionAnalytics:"custom"
} as const satisfies Record<string,Tier>;
export type Feature=keyof typeof FEATURES;
const order:Record<Tier,number>={free:0,pro:1,plus:2,custom:3};
/** Policy evaluation only. Never replace authenticated resource ownership or OAuth scope checks. Custom grants must be explicit. */
export function proposedFeatureAllowed(tier:Tier,feature:string,customGrants:readonly string[]=[]):boolean {
 if(!Object.prototype.hasOwnProperty.call(FEATURES,feature))return false;
 const minimum=FEATURES[feature as Feature];
 if(minimum==="free")return true;
 return tier==="custom" ? customGrants.includes(feature) : order[tier]>=order[minimum];
}

/** Customer-facing commercial catalogue. Availability is not implied by a listed capability. */
export const CORE_MODULES=[
 {name:"Content Studio",included:"Write, edit and save posts",extra:"AI content strategies and generation"},
 {name:"Design Studio",included:"Manual graphics and editing",extra:"AI and bulk design generation"},
 {name:"Plan Studio",included:"Individual post planning and ideas",extra:"Campaign development and management"},
 {name:"Calendar",included:"Manual scheduling",extra:"Recurring and bulk scheduling"},
 {name:"Brand Intelligence",included:"Brand identity, audience and guidelines",extra:"Advanced research and brand templates"},
 {name:"Analytics",included:"All available social performance metrics, history, comparisons, charts and manual exports",extra:"AI optimization and automated branded reports"},
 {name:"Integrations",included:"Supported connections and manual transfers",extra:"Direct cloud file selection, imports and automated synchronization"},
 {name:"AI assistance",included:"Initial external AI allowance",extra:"Additional AI capacity and advanced workflows"},
 {name:"Library",included:"Store and organize content",extra:"Additional storage and automation"},
 {name:"Customers",included:"Basic customer awareness through social activity",extra:"Dedicated CRM and conversion tools"},
] as const;

export const EXTENSION_CATEGORIES=[
 {key:"capacity",name:"Capacity",benefit:"Do more",items:[
  {name:"Storage",description:"Additional file capacity"},
  {name:"Brands",description:"Manage more brands"},
  {name:"Social accounts",description:"Additional account slots"},
  {name:"Publications",description:"More monthly publications"},
  {name:"Team members",description:"Additional collaboration capacity"},
 ]},
 {key:"intelligence",name:"Intelligence",benefit:"Make better decisions",items:[
  {name:"AI actions",description:"Additional external AI capacity"},
  {name:"Advanced research",description:"Brand, competitor and audience insights"},
  {name:"AI performance recommendations",description:"Additional AI-assisted interpretation and optimization, not access to performance data"},
 ]},
 {key:"automation",name:"Automation",benefit:"Save time",items:[
  {name:"Campaigns",description:"Create and manage campaigns"},
  {name:"Recurring workflows",description:"Approved recurring tasks and scheduling"},
  {name:"Bulk design",description:"Generate and manage designs at scale"},
  {name:"Automated reporting",description:"Recurring reports and summaries"},
  {name:"Direct cloud file imports",description:"Four complimentary selected-file imports across cloud providers; purchase additional import capacity when available."},
 ]},
 {key:"conversion",name:"Conversion",benefit:"Generate business",items:[
  {name:"CRM",description:"Dedicated lead and customer management"},
  {name:"Customer communication",description:"Email and messaging workflows"},
  {name:"Conversion analytics",description:"Track customer and business outcomes"},
 ]},
] as const;

export const STANDALONE_FEATURE_GROUPS={
 advancedBrand:["advancedBrand","brandTemplates"],
 advancedAnalytics:["websiteAnalytics","limitedAdAnalytics"],
 campaigns:["campaignCreate","campaignManage","advancedPlanning"],
 recurringWorkflows:["recurringWorkflow"],
 multiBrandCampaigns:["multiBrandCampaign"],
 bulkDesign:["bulkDesign"],
 teamWorkflows:["teamWorkflow"],
 crm:["crm"],
 customerEmailDraft:["customerEmailDraft"],
 customerEmailSend:["customerEmailSend"],
 customerMessaging:["customerMessaging"],
 conversionAnalytics:["conversionAnalytics"],
} as const satisfies Record<string,readonly Feature[]>;

export type StandaloneFeatureGroup=keyof typeof STANDALONE_FEATURE_GROUPS;
export type VerifiedExtensionGrant={workspaceId:string;group:StandaloneFeatureGroup;startsAt:number;expiresAt:number;revoked:boolean};
/**
 * Shadow commercial policy only. Pass grants obtained from a trusted server-side
 * entitlement store, NEVER from user metadata or a request body. This function
 * neither authorizes a resource/action nor reserves capacity. No checkout or
 * grant issuance is implemented. Capacity-only passes grant no features.
 */
export function proposedValueFeatureAllowed(input:{workspaceId:string;feature:string;packageTier:Tier;now:number;verifiedGrants?:readonly VerifiedExtensionGrant[];customGrants?:readonly string[]}):boolean {
 if(!Object.prototype.hasOwnProperty.call(FEATURES,input.feature))return false;
 if(FEATURES[input.feature as Feature]==="free")return true;
 if(!input.workspaceId||!Number.isFinite(input.now))return false;
 if(proposedFeatureAllowed(input.packageTier,input.feature,input.customGrants??[]))return true;
 return (input.verifiedGrants??[]).some(grant=>{
  if(grant.workspaceId!==input.workspaceId||grant.revoked||!Number.isFinite(grant.startsAt)||!Number.isFinite(grant.expiresAt)||grant.startsAt>input.now||grant.expiresAt<=input.now)return false;
  if(!Object.prototype.hasOwnProperty.call(STANDALONE_FEATURE_GROUPS,grant.group))return false;
  return (STANDALONE_FEATURE_GROUPS[grant.group] as readonly string[]).includes(input.feature);
 });
}

/** Approved starter allowance, shared across providers. No live enforcement until server-metered transfer. */
export const CLOUD_IMPORT_STARTER={included:4,scope:"customer",period:"one-time",unit:"completed logical file import"} as const;
