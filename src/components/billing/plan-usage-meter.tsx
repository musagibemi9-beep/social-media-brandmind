import Link from "next/link";
import "./plan-usage.css";

/** Agent-delivered meter presentation, with verified usage inputs.
 * Unknown totals or unverified limits must not be displayed as zero or unlimited.
 */
export type UsageMetric = "publications" | "ai_actions" | "reports" | "campaigns" | "accounts" | "brands" | "storage";
export type MeterState = {
  planName: string;
  paymentStatus?: string | null;
  usage: Partial<Record<UsageMetric, number | null>>;
  limits?: Partial<Record<UsageMetric, number | null>>;
};
const METRIC_COPY: Record<UsageMetric, { label: string; unit: string }> = {
  publications: { label: "Posts published", unit: "this month (UTC)" },
  ai_actions: { label: "AI actions", unit: "this month" },
  reports: { label: "Reports", unit: "this month" },
  campaigns: { label: "Campaigns", unit: "active" },
  accounts: { label: "Social accounts", unit: "connected" },
  brands: { label: "Brands", unit: "in workspace" },
  storage: { label: "Storage (MiB)", unit: "used" },
};
export default function PlanUsageMeter({
  state,
  metrics = ["publications", "ai_actions"],
  compact = false,
}: {
  state: MeterState;
  metrics?: UsageMetric[];
  compact?: boolean;
}) {
  const rows = metrics.map((metric) => {
    const used = state.usage[metric] ?? null;
    const limit = state.limits?.[metric] ?? null;
    const pct = used !== null && limit !== null && limit > 0
      ? Math.min(100, Math.floor((used / limit) * 100))
      : null;
    return { metric, used, limit, pct };
  });
  const worst = rows.reduce<number>((max, row) => Math.max(max, row.pct ?? 0), 0);
  const tone = worst >= 100 ? "over" : worst >= 80 ? "near" : "fine";
  return (
    <section className={`ar-usage${compact ? " is-compact" : ""}`} data-tone={tone} aria-label="Plan usage">
      <header className="ar-usage-head">
        <p className="ar-usage-plan">
          <span>{state.planName}</span>
          {state.paymentStatus && <em>{state.paymentStatus}</em>}
        </p>
        <Link href="/dashboard/plans#extensions" className="ar-usage-link">
          {tone === "fine" ? "Manage plan" : "Explore extensions"} →
        </Link>
      </header>
      <ul className="ar-usage-rows">
        {rows.map((row) => {
          const { label, unit } = METRIC_COPY[row.metric];
          const over = row.pct != null && row.pct >= 100;
          const critical = row.pct != null && row.pct >= 95 && row.pct < 100;
          return (
            <li key={row.metric} className="ar-usage-row">
              <div className="ar-usage-row-head">
                <span className="ar-usage-label">{label}</span>
                <span className="ar-usage-value">
                  {row.used === null ? "Unavailable" : row.used.toLocaleString("en-US")}
                  {row.used !== null && row.limit !== null ? ` / ${row.limit.toLocaleString("en-US")}` : ""}
                  {row.used !== null && row.limit === null ? " / Unlimited" : ""}
                </span>
              </div>
              {row.pct !== null && row.used !== null && row.limit !== null ? (
                <div
                  className="ar-usage-bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={row.limit}
                  aria-valuenow={Math.min(row.used, row.limit)}
                  aria-valuetext={`${row.used} of ${row.limit}`}
                  aria-label={`${label} ${unit}`}
                >
                  <span style={{ width: `${row.pct}%` }} data-over={over || critical ? "true" : undefined} />
                </div>
              ) : (
                <p className="ar-usage-warn">
                  {row.used === null ? "Live usage unavailable (fail-safe)." : unit + " · recorded usage"}
                </p>
              )}
              {row.pct != null && row.pct >= 80 && (
                <p className="ar-usage-warn">
                  {over
                    ? `${label} at capacity. Existing items remain intact.`
                    : critical
                      ? `${row.pct}% used (95%+ critical threshold). New additions pause cleanly at 100%.`
                      : `${row.pct}% used ${unit}.`}{" "}
                  <Link href="/dashboard/plans#extensions">Explore extensions</Link>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
