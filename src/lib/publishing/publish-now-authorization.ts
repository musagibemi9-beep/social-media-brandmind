export function canUserPublishForBrand(input: {
  userId: string;
  workspaceOwnerId?: string | null;
  memberRole?: string | null;
}): boolean {
  if (!input.userId) return false;
  if (input.workspaceOwnerId && input.workspaceOwnerId === input.userId) return true;
  return input.memberRole === "owner" || input.memberRole === "admin";
}
