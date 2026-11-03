export type AccountWorkspace = { id: string; name: string; brandIds: string[] };

// Never substitute another brand's accounts when the URL selects a different brand.
export function resolveAccountScope(pathname: string, workspaces: AccountWorkspace[], selectedWorkspaceId: string) {
  const brandId = pathname.match(/^\/dashboard\/brands\/([^/]+)(?:\/|$)/)?.[1] ?? null;
  const workspace = brandId
    ? workspaces.find((item) => item.brandIds.includes(brandId))
    : workspaces.find((item) => item.id === selectedWorkspaceId);
  return {
    brandId, workspace,
    accountsHref: brandId ? `/dashboard/brands/${encodeURIComponent(brandId)}/social-accounts` : "/dashboard/social-accounts",
  };
}
export function visibleSocialAccounts<T extends { brand_id: string }>(
  accounts: readonly T[], scope: ReturnType<typeof resolveAccountScope>,
): T[] {
  if (scope.brandId) return accounts.filter((account) => !!scope.workspace && account.brand_id === scope.brandId);
  return accounts.filter((account) => scope.workspace?.brandIds.includes(account.brand_id) ?? false);
}


export function resolveGlobalAccountsDestination(
  brandIds: readonly string[],
  requestedBrandId?: string | null,
): string | null {
  if (requestedBrandId) {
    return brandIds.includes(requestedBrandId)
      ? `/dashboard/brands/${encodeURIComponent(requestedBrandId)}/social-accounts`
      : null;
  }

  if (brandIds.length === 1) {
    return `/dashboard/brands/${encodeURIComponent(brandIds[0])}/social-accounts`;
  }

  return null;
}
