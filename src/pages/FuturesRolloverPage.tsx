import { useState } from "react";
import { Repeat } from "lucide-react";
import { useGetFuturesRolloverQuery, type RolloverRowDto } from "../api/futuresApi";
import { FuturesGuard, inr, titleCase } from "../features/futures/FuturesGuard";

/** Futures rollover: current vs next month, rollover %, calendar spread and carry, expiry stage. Nothing rolls automatically. */

const STAGE_STYLE: Record<NonNullable<RolloverRowDto["stage"]>, string> = {
  NORMAL: "bg-surface-sunken text-ink-muted",
  MONITOR_ROLLOVER: "bg-primary-soft text-primary",
  COMPARE_CONTRACTS: "bg-warn-soft text-warn",
  RESTRICT_OVERNIGHT: "bg-loss-soft text-loss",
  EXPIRY_DAY: "bg-loss-soft text-loss",
  EXPIRED: "bg-loss-soft text-loss",
};
const compact = (v: number | null) => (v === null ? "—" : v >= 1e7 ? `${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(2)} L` : v.toLocaleString("en-IN"));

function RolloverContent() {
  const { data, isLoading, error } = useGetFuturesRolloverQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const [attentionOnly, setAttentionOnly] = useState(false);
  const rows = (data?.rows ?? []).filter((r) => !attentionOnly || (r.stage && r.stage !== "NORMAL"));
  const reminders = (data?.rows ?? []).filter((r) => r.reminder);
  return (
    <div className="page p-4 md:p-6">
      <div className="page-header">
        <div>
          <h1 className="flex items-center gap-2"><Repeat size={22} className="text-primary" />Futures rollover</h1>
          <p className="page-subtitle">How open interest is moving from the current to the next month, what rolling costs, and how close each contract is to expiry. Positions are never rolled automatically.</p>
        </div>
      </div>
      {error && <section className="card p-4 text-sm text-loss">Couldn't load rollover data. {(error as { message?: string }).message ?? ""}</section>}
      {reminders.length > 0 && (
        <section className="card mb-4 border-warn p-3 text-sm">
          <strong className="text-ink">Reminders</strong>
          <ul className="m-0 mt-1 list-disc pl-5 text-ink-muted">{reminders.map((r) => <li key={r.underlying}>{r.reminder}</li>)}</ul>
        </section>
      )}
      <section className="card p-4">
        <label className="flex items-center gap-2 text-xs text-ink-muted"><input type="checkbox" checked={attentionOnly} onChange={(e) => setAttentionOnly(e.target.checked)} />Only contracts that need attention</label>
        {isLoading && <p className="empty-state">Loading…</p>}
        {data && rows.length === 0 && <p className="empty-state">{attentionOnly ? "No contract is near expiry." : "No futures data yet."}</p>}
        {rows.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Underlying</th><th>Current</th><th>Next</th><th className="text-right">Trading days</th><th>Stage</th><th className="text-right">Rollover</th><th className="text-right">Calendar spread</th><th className="text-right">Carry / yr</th><th>Settlement</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.underlying}>
                    <td className="font-semibold text-ink">{r.underlying}</td>
                    <td className="whitespace-nowrap text-xs">{r.current ? <>{r.current.expiry} · {inr(r.current.ltp)}<div className="text-ink-faint">OI {compact(r.current.oi)}</div></> : "—"}</td>
                    <td className="whitespace-nowrap text-xs">{r.next ? <>{r.next.expiry} · {inr(r.next.ltp)}<div className="text-ink-faint">OI {compact(r.next.oi)}</div></> : "—"}</td>
                    <td className="text-right">{r.tradingDaysToExpiry ?? "—"}</td>
                    <td>{r.stage ? <span title={r.policy ?? ""} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STAGE_STYLE[r.stage]}`}>{titleCase(r.stage)}</span> : "—"}</td>
                    <td className="whitespace-nowrap text-right">{r.rolloverPct === null ? "—" : `${r.rolloverPct.toFixed(1)}%`}{r.rolloverChangeToday !== null && <div className="text-[11px] text-ink-faint">{r.rolloverChangeToday >= 0 ? "+" : ""}{r.rolloverChangeToday.toFixed(2)} pts today</div>}</td>
                    <td className="whitespace-nowrap text-right">{r.calendarSpread === null ? "—" : inr(r.calendarSpread)}{r.calendarSpreadPct !== null && <div className="text-[11px] text-ink-faint">{r.calendarSpreadPct.toFixed(3)}%</div>}</td>
                    <td className="text-right">{r.annualisedCarryPct === null ? "—" : `${r.annualisedCarryPct.toFixed(2)}%`}</td>
                    <td className="text-xs" title={r.settlement === "PHYSICAL" ? "Holding a stock future into expiry means taking or giving delivery" : "Settled in cash at expiry"}>{r.settlement === "CASH" ? "Cash" : "Physical delivery"}</td>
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

export function FuturesRolloverPage() {
  return <FuturesGuard feature="FUTURES_ROLLOVER_ENABLED"><RolloverContent /></FuturesGuard>;
}
