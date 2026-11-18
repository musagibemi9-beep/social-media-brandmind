/** Inference access checks are fail-closed. Never return secrets, operator IDs or environment values to clients. */
export type CloudGate = "CLOUD_ADMIN_REVIEW_REQUIRED"|"CLOUD_FREE_PLAN_REVIEW_REQUIRED"|"CLOUD_CREDENTIALS_MISSING"|"CLOUD_OPERATOR_NOT_APPROVED"|"CLOUD_READY";
export function cloudGate(env:Readonly<Record<string,string|undefined>>,userId:string):CloudGate{
 if(env.BRANDMIND_CLOUD_ADMIN_APPROVED!=="true")return "CLOUD_ADMIN_REVIEW_REQUIRED";
 if(env.BRANDMIND_CLOUD_FREE_PLAN_VERIFIED!=="true")return "CLOUD_FREE_PLAN_REVIEW_REQUIRED";
 if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID||"")||!env.CLOUDFLARE_API_TOKEN?.trim())return "CLOUD_CREDENTIALS_MISSING";
 if(!userId||!String(env.BRANDMIND_CLOUD_APPROVED_OPERATORS||"").split(",").map(v=>v.trim()).filter(Boolean).includes(userId))return "CLOUD_OPERATOR_NOT_APPROVED";
 return "CLOUD_READY";
}
export const cloudGateMessages:Record<CloudGate,string>={
 CLOUD_ADMIN_REVIEW_REQUIRED:"Cloud AI pilot is awaiting administrator review. No provider request was sent.",
 CLOUD_FREE_PLAN_REVIEW_REQUIRED:"The administrator must verify the free-plan safeguards before cloud generation. No provider request was sent.",
 CLOUD_CREDENTIALS_MISSING:"Cloud AI server credentials are missing or invalid. Contact the administrator.",
 CLOUD_OPERATOR_NOT_APPROVED:"This account is not approved for the cloud AI pilot. Contact the administrator.",
 CLOUD_READY:"Cloud AI account approval is configured; database quota reservation is still checked for every request."
};
