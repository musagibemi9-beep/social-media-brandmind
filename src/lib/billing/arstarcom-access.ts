/** Shadow policy foundation only. Do not use this as an enforcement bypass or trust browser-supplied snapshots. */
import {OFFERS,FEATURES,proposedFeatureAllowed,type Feature,type Tier,type Meter} from "./arstarcom-offers";
export type AccessSnapshot={planKey:string|null;paymentStatus:string|null;membershipVerified:boolean;resourceVerified:boolean;scopeVerified:boolean;customGrants?:readonly Feature[]};
export type AccessDecision={allowed:boolean;reason:"allowed"|"not_authorized"|"unknown_feature"|"legacy_review"|"subscription_inactive"|"upgrade_required";tier:Tier|null};
export function evaluateShadowAccess(snapshot:AccessSnapshot,feature:string):AccessDecision{
 if(!snapshot.membershipVerified||!snapshot.resourceVerified||!snapshot.scopeVerified)return {allowed:false,reason:"not_authorized",tier:null};
 if(!Object.prototype.hasOwnProperty.call(FEATURES,feature))return {allowed:false,reason:"unknown_feature",tier:null};
 const key=snapshot.planKey??"free";
 if(key==="legacy"||key==="creator"||key==="studio")return {allowed:false,reason:"legacy_review",tier:null};
 if(key!=="free"&&key!=="pro"&&key!=="plus"&&key!=="custom")return {allowed:false,reason:"unknown_feature",tier:null};
 if(key!=="free"&&snapshot.paymentStatus!=="active")return {allowed:false,reason:"subscription_inactive",tier:key};
 const allowed=proposedFeatureAllowed(key,feature,snapshot.customGrants??[]);
 return {allowed,reason:allowed?"allowed":"upgrade_required",tier:key};
}
export function shadowAllowance(tier:Tier,meter:Meter,customLimit?:number):number|null{
 if(tier==="custom")return Number.isSafeInteger(customLimit)&&Number(customLimit)>=0?Number(customLimit):null;
 return OFFERS.find(p=>p.key===tier)?.allowances?.[meter]??null;
}
/** A pure preflight calculation, not a reservation. Persistent atomic locking is mandatory before execution. */
export function previewReservation(limit:number|null,committed:number,reserved:number,requested:number){
 if(limit===null||![limit,committed,reserved,requested].every(Number.isSafeInteger)||limit<0||committed<0||reserved<0||requested<=0)return {allowed:false,remaining:null};
 const remaining=Math.max(0,limit-committed-reserved);
 return {allowed:requested<=remaining,remaining};
}
