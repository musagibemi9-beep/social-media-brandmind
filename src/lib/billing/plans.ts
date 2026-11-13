export type BrandMindPlanKey = "free" | "creator" | "studio" | "legacy";
export type BrandMindPlan = {
  key: BrandMindPlanKey;
  name: string;
  monthlyUGX: number | null;
  accountLimit: number;
  description: string;
  included: readonly string[];
};
export const BRANDMIND_PLANS: readonly BrandMindPlan[] = [
  {key:"free",name:"Free",monthlyUGX:0,accountLimit:3,
    description:"Start connecting your core channels.",
    included:["3 social account slots","Post planning and drafts","Basic publishing diagnostics"]},
  {key:"creator",name:"Creator",monthlyUGX:19000,accountLimit:8,
    description:"For active creators and growing small businesses.",
    included:["8 social account slots","Multi-channel calendar","Media preflight checks"]},
  {key:"studio",name:"Studio",monthlyUGX:49000,accountLimit:25,
    description:"For growing teams and agencies managing several brands.",
    included:["25 social account slots","Multiple brands","Advanced publishing workspace"]},
] as const;
export const DEFAULT_FREE_ACCOUNT_LIMIT = 3;
export const PROPOSED_PRICING_NOTE =
  "Introductory prices are proposed, not an active offer. Billing is disabled pending payment-provider verification and a checkout security review.";
export function visiblePlan(key: string | null | undefined): BrandMindPlan | null {
  return BRANDMIND_PLANS.find(plan=>plan.key===key)??null;
}
export function connectionSlots(input:{planKey?:string|null;accountLimit?:number|null;used:number}){
  const plan=visiblePlan(input.planKey);
  const limit=Number.isInteger(input.accountLimit)&&Number(input.accountLimit)>=1
    ?Number(input.accountLimit):plan?.accountLimit??DEFAULT_FREE_ACCOUNT_LIMIT;
  const used=Math.max(0,Math.trunc(input.used));
  return {used,limit,remaining:Math.max(0,limit-used),limitReached:used>=limit};
}
