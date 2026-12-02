import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { summarizeVerifiedOutcomes } from "@/lib/crm/outcome-validation";

const sources = ["manual", "website", "social", "referral", "other"] as const;

export default async function CrmReports({ brandId }: { brandId: string }) {
  const db = await createClient();
  const [rows, outcomeResult] = await Promise.all([
    Promise.all(
      sources.map(async (source) => {
        const base = () =>
          db
            .from("brandmind_crm_leads")
            .select("id", { count: "exact", head: true })
            .eq("brand_id", brandId)
            .eq("source", source);
        const [total, won, lost] = await Promise.all([
          base(),
          base().eq("stage", "won"),
          base().eq("stage", "lost"),
        ]);
        return {
          source,
          total: total.error ? null : total.count,
          won: won.error ? null : won.count,
          lost: lost.error ? null : lost.count,
        };
      }),
    ),
    db
      .from("brandmind_crm_leads")
      .select("outcome_type,outcome_value,outcome_currency")
      .eq("brand_id", brandId)
      .not("outcome_type", "is", null)
      .limit(1000),
  ]);

  const sum = (key: "total" | "won" | "lost") =>
    rows.some((r) => r[key] === null) ? null : rows.reduce((s, r) => s + (r[key] ?? 0), 0);
  const total = sum("total"),
    won = sum("won"),
    lost = sum("lost");
  const rate = won !== null && lost !== null && won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null;
  const outcomes = summarizeVerifiedOutcomes(outcomeResult.data ?? []);
  const currencyList = Object.entries(outcomes.totalsByCurrency);

  return (
    <section className="space-y-4">
      <div className="ar-simple-header">
        <h2>Lead performance</h2>
        <small>All time · real records only</small>
      </div>
      <div className="ar-crm-metrics">
        {[
          { label: "Recorded leads", value: total },
          { label: "Won leads", value: won },
          { label: "Lost leads", value: lost },
          { label: "Closed win rate", value: rate === null ? null : rate + "%" },
        ].map((item) => (
          <div className="ar-crm-report-metric" key={item.label}>
            <small>{item.label}</small>
            <strong>{item.value ?? "—"}</strong>
          </div>
        ))}
      </div>

      <div className="ar-crm-metrics">
        {[
          { label: "Verified outcomes", value: outcomeResult.error ? null : outcomes.recordedCount },
          { label: "Sales", value: outcomeResult.error ? null : outcomes.counts.sale },
          { label: "Bookings", value: outcomeResult.error ? null : outcomes.counts.booking },
          {
            label: "Recorded value",
            value: outcomeResult.error
              ? null
              : currencyList.length
                ? currencyList.map(([c, v]) => `${c} ${v.toLocaleString()}`).join(" · ")
                : "—",
          },
        ].map((item) => (
          <div className="ar-crm-report-metric" key={item.label}>
            <small>{item.label}</small>
            <strong>{item.value ?? "—"}</strong>
          </div>
        ))}
      </div>

      <div className="ar-crm-report-table">
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Leads</th>
              <th>Won</th>
              <th>Lost</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.source}>
                <th className="capitalize">{r.source}</th>
                <td>{r.total ?? "—"}</td>
                <td>{r.won ?? "—"}</td>
                <td>{r.lost ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>About this report</summary>
        <p>
          Based strictly on recorded lead sources, stages, and manually verified outcomes — excluding synthetic demos and never estimating unrecorded revenue.
        </p>
      </details>
      {total === null && <Link href="/support">Contact support</Link>}
    </section>
  );
}
