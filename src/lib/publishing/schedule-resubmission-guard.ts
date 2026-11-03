export type ExistingScheduleTarget = {
  id: string;
  social_account_id: string;
  status: string;
};

export function validateScheduleResubmission(
  requestedAccountIds: readonly string[],
  existingTargets: readonly ExistingScheduleTarget[],
): { valid: true } | { valid: false; code: "TARGET_ALREADY_PROCESSED" | "DUPLICATE_TARGET"; message: string } {
  const seen = new Set<string>();
  for (const target of existingTargets) {
    if (!requestedAccountIds.includes(target.social_account_id)) continue;
    if (seen.has(target.social_account_id)) {
      return {valid:false,code:"DUPLICATE_TARGET",message:"Duplicate destination records require manual review before scheduling."};
    }
    seen.add(target.social_account_id);
    // Never allow an upsert to reopen a previously sent, failed or uncertain post.
    // Recovery of failed posts uses its separate guarded workflow.
    if (target.status !== "queued") {
      return {valid:false,code:"TARGET_ALREADY_PROCESSED",
        message:"This destination has already entered publishing, completed, failed or was canceled. Choose a new content item or use the guarded recovery flow. Existing receipts are preserved."};
    }
  }
  return {valid:true};
}
