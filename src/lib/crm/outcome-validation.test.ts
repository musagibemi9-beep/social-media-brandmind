import { describe, expect, it } from "vitest";
import { summarizeVerifiedOutcomes, validateLeadOutcome } from "./outcome-validation";

describe("CRM verified outcome validation & summarization", () => {
  it("validates outcome type, numeric value, and normalizes currency", () => {
    expect(
      validateLeadOutcome({
        outcomeType: "sale",
        outcomeValue: "249.555",
        outcomeCurrency: "ugx",
        nextAction: "Send receipt",
      }),
    ).toEqual({
      outcomeType: "sale",
      outcomeValue: 249.56,
      outcomeCurrency: "UGX",
      outcomeNotes: null,
      nextAction: "Send receipt",
    });

    expect(() =>
      validateLeadOutcome({ outcomeType: "sale", outcomeValue: "-12" }),
    ).toThrow("non-negative");
  });

  it("summarizes only explicitly recorded verified outcomes without inventing revenue", () => {
    const summary = summarizeVerifiedOutcomes([
      { outcome_type: "sale", outcome_value: 120, outcome_currency: "USD" },
      { outcome_type: "booking", outcome_value: null, outcome_currency: null },
      { outcome_type: null, outcome_value: 999, outcome_currency: "USD" },
    ]);
    expect(summary.recordedCount).toBe(2);
    expect(summary.counts.sale).toBe(1);
    expect(summary.counts.booking).toBe(1);
    expect(summary.totalsByCurrency).toEqual({ USD: 120 });
  });
});
