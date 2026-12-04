import { useState } from "react";
import { History } from "lucide-react";
import { useGetFuturesPredictionsQuery, type OutcomeResult, type PredictionSummaryDto } from "../api/futuresApi";
import { FuturesGuard, inr, titleCase } from "../features/futures/FuturesGuard";

/**
 * Futures prediction history: every BUY/SELL the radar issued, stored unchanged, with what happened afterwards.
 * Small samples are labelled as such - a hit rate from a handful of predictions proves nothing.
 */

const RESULT_STYLE: Record<OutcomeResult, string> = {
  TARGET: "bg-profit-soft text-profit",
  STOP: "bg-loss-soft text-loss",
  AMBIGUOUS: "bg-loss-soft text-loss",
  TIMEOUT: "bg-surface-sunken text-ink-muted",
  NO_DATA: "bg-surface-sunken text-ink-faint",
};

function Summary({ title, s }: { title: string; s: PredictionSummaryDto }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="text-xs font-semibold text-ink-muted">{title}</div>
      <div className="mt-1 text-sm text-ink">
        {s.issued} issued · {s.evaluated} evaluated · {s.pending} pending
      </div>
      <div className="mt-1 text-xs text-ink-muted">
        Target {s.target} · Stop {s.stop} · Ambiguous {s.ambiguous} · Timeout {s.timeout}
      </div>
      <div className="mt-1 text-sm">
        Hit rate <strong>{s.hitRate === null ? "—" : `${(s.hitRate * 100).toFixed(0)}%`}</strong> · Avg <strong>{s.averageR === null ? "—" : `${s.averageR.toFixed(2)}R`}</strong>
      </div>
      {s.sampleWarning && <div className="mt-1 text-[11px] text-warn">{s.sampleWarning}</div>}
    </div>
  );
}

function PredictionsContent() {
  const [filters, setFilters] = useState<{ profile?: string; strategy?: string; result?: string }>({});
  const { data, isLoading, error } = useGetFuturesPredictionsQuery(filters, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  return (
    <div className="page p-4 md:p-6">
      <div className="page-header">
        <div>
          <h1 className="flex items-center gap-2"><History size={22} className="text-primary" />Futures predictions</h1>
          <p className="page-subtitle">Every BUY / SELL the Futures Radar issued, stored unchanged, and what the price did next. A stop and target touched in the same bar counts as a loss. R is gross, before charges.</p>
        </div>
      </div>
      {error && <section className="card p-4 text-sm text-loss">Couldn't load predictions. {(error as { message?: string }).message ?? ""}</section>}
      {data && (
        <section className="mb-4 grid gap-3 md:grid-cols-3">
          <Summary title="All strategies" s={data.summary.overall} />
          {Object.entries(data.summary.byStrategy).map(([id, s]) => <Summary key={id} title={id} s={s} />)}
        </section>
      )}
      <section className="card p-4">
        <div className="flex flex-wrap gap-2">
          <select aria-label="Profile" className="sb-input !min-h-0 !w-auto !py-1 text-xs" value={filters.profile ?? ""} onChange={(e) => setFilters({ ...filters, profile: e.target.value || undefined })}>
            <option value="">All profiles</option><option value="SWING">Swing</option><option value="INTRADAY">Intraday</option>
          </select>
          <select aria-label="Outcome" className="sb-input !min-h-0 !w-auto !py-1 text-xs" value={filters.result ?? ""} onChange={(e) => setFilters({ ...filters, result: e.target.value || undefined })}>
            <option value="">Any outcome</option><option value="PENDING">Pending</option><option value="TARGET">Target</option><option value="STOP">Stop</option><option value="AMBIGUOUS">Ambiguous</option><option value="TIMEOUT">Timeout</option>
          </select>
        </div>
        {isLoading && <p className="empty-state">Loading…</p>}
        {data && data.items.length === 0 && <p className="empty-state">No predictions yet. One is recorded the first time the radar issues a BUY or SELL - NO TRADE results aren't recorded.</p>}
        {data && data.items.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Issued</th><th>Instrument</th><th>Signal</th><th>Strategy</th><th className="text-right">Entry</th><th className="text-right">Stop</th><th className="text-right">Targets</th><th>Outcome</th><th className="text-right">R</th></tr></thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap text-xs">{new Date(p.predictedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}<div className="text-ink-faint">{titleCase(p.profile)}</div></td>
                    <td className="whitespace-nowrap"><span className="font-semibold text-ink">{p.underlying}</span><div className="text-[11px] text-ink-faint">{p.tradingSymbol}</div></td>
                    <td className={p.signal === "BUY" ? "font-bold text-profit" : "font-bold text-loss"}>{p.signal}</td>
                    <td className="text-xs">{p.strategyId} v{p.strategyVersion}</td>
                    <td className="text-right text-xs">{inr(p.referencePrice)}</td>
                    <td className="text-right text-xs">{inr(p.stopLoss)}</td>
                    <td className="whitespace-nowrap text-right text-xs">{p.targets.map((t) => inr(t)).join(" / ")}</td>
                    <td>{p.outcome ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${RESULT_STYLE[p.outcome.result]}`}>{titleCase(p.outcome.result)}{p.outcome.result === "TARGET" && p.outcome.maxTargetReached > 1 ? ` (T${p.outcome.maxTargetReached})` : ""}</span> : <span className="text-xs text-ink-faint">pending until {new Date(p.horizonEndsAt).toLocaleDateString("en-IN")}</span>}</td>
                    <td className="text-right text-xs">{p.outcome?.realizedR === null || p.outcome?.realizedR === undefined ? "—" : p.outcome.realizedR.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function FuturesPredictionsPage() {
  return <FuturesGuard feature="FUTURES_PREDICTION_ENABLED"><PredictionsContent /></FuturesGuard>;
}
