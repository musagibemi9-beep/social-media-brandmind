export const LEAD_OUTCOME_TYPES = [
  "sale",
  "booking",
  "lead",
  "inquiry",
  "conversion",
  "no_action",
] as const;

export type LeadOutcomeType = (typeof LEAD_OUTCOME_TYPES)[number];

export interface ValidatedOutcomeInput {
  outcomeType: LeadOutcomeType;
  outcomeValue: number | null;
  outcomeCurrency: string | null;
  outcomeNotes: string | null;
  nextAction: string | null;
}

export function validateLeadOutcome(input: {
  outcomeType: string;
  outcomeValue?: string;
  outcomeCurrency?: string;
  outcomeNotes?: string;
  nextAction?: string;
}): ValidatedOutcomeInput {
  const outcomeType = input.outcomeType.trim() as LeadOutcomeType;
  if (!LEAD_OUTCOME_TYPES.includes(outcomeType)) {
    throw new Error("Choose a valid outcome type.");
  }

  const rawValue = (input.outcomeValue ?? "").trim();
  let outcomeValue: number | null = null;
  if (rawValue) {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 999_999_999) {
      throw new Error("Outcome value must be a non-negative number.");
    }
    outcomeValue = Math.round(parsed * 100) / 100;
  }

  const rawCurrency = (input.outcomeCurrency ?? "").trim().toUpperCase();
  const outcomeCurrency =
    outcomeValue !== null ? (/^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : "USD") : null;

  const outcomeNotes = (input.outcomeNotes ?? "").trim().slice(0, 1000) || null;
  const nextAction = (input.nextAction ?? "").trim().slice(0, 240) || null;

  return {
    outcomeType,
    outcomeValue,
    outcomeCurrency,
    outcomeNotes,
    nextAction,
  };
}

export function summarizeVerifiedOutcomes(
  leads: Array<{
    outcome_type?: string | null;
    outcome_value?: number | string | null;
    outcome_currency?: string | null;
  }>,
) {
  const counts: Record<LeadOutcomeType, number> = {
    sale: 0,
    booking: 0,
    lead: 0,
    inquiry: 0,
    conversion: 0,
    no_action: 0,
  };
  const totalsByCurrency: Record<string, number> = {};
  let recordedCount = 0;

  for (const row of leads) {
    const t = row.outcome_type as LeadOutcomeType | null | undefined;
    if (!t || !(t in counts)) continue;
    counts[t] += 1;
    recordedCount += 1;
    const numeric = typeof row.outcome_value === "number" ? row.outcome_value : Number(row.outcome_value);
    if (Number.isFinite(numeric) && numeric > 0) {
      const curr = (row.outcome_currency || "USD").toUpperCase();
      totalsByCurrency[curr] = Math.round(((totalsByCurrency[curr] ?? 0) + numeric) * 100) / 100;
    }
  }

  return { recordedCount, counts, totalsByCurrency };
}
