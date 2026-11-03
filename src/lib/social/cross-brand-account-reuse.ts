export type ProviderAccountCandidate = {
  id: string;
  platform: string;
  provider_account_id: string;
};

export type ExistingProviderAccount = {
  brand_id: string;
  platform: string;
  provider_account_id: string;
  status: string;
  metadata?: Record<string, unknown> | null;
  brand_name?: string | null;
};

export type CrossBrandReuseConflict = {
  candidateId: string;
  brandId: string;
  brandName: string | null;
};

export function findCrossBrandReuseConflicts(
  candidates: readonly ProviderAccountCandidate[],
  existingAccounts: readonly ExistingProviderAccount[],
  currentBrandId: string,
): CrossBrandReuseConflict[] {
  const seen = new Set<string>();
  const conflicts: CrossBrandReuseConflict[] = [];

  for (const candidate of candidates) {
    for (const account of existingAccounts) {
      if (account.brand_id === currentBrandId) continue;
      if (account.status === "disconnected") continue;
      if (account.metadata?.brandmindArchived === true) continue;
      if (account.platform !== candidate.platform) continue;
      if (account.provider_account_id !== candidate.provider_account_id) continue;

      const key = `${candidate.id}:${account.brand_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      conflicts.push({
        candidateId: candidate.id,
        brandId: account.brand_id,
        brandName: account.brand_name ?? null,
      });
    }
  }

  return conflicts;
}
