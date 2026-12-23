import { useState } from "react";
import { Link } from "react-router-dom";
import { Bot } from "lucide-react";
import { useGetFuturesAutoPilotQuery, useSetFuturesAutoPilotMutation } from "../../api/futuresApi";
import { inr, pnlTone, rupees } from "./FuturesGuard";

/**
 * Futures paper auto-pilot switch + what it did. Practice money only: the backend places orders in the futures paper
 * account and never sends anything to a broker.
 */

const time = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

function outcome(t: { status: string; rejectReason: string | null; position: { status: string; exitReason: string | null; realizedPnl: number | null } | null }) {
  if (t.status === "REJECTED") return { text: `Not placed: ${t.rejectReason ?? "rejected"}`, tone: "text-ink-muted" };
  if (!t.position) return { text: t.status.toLowerCase(), tone: "text-ink-muted" };
  if (t.position.status === "OPEN") return { text: "Open", tone: "text-ink" };
  return { text: `${rupees(t.position.realizedPnl)} · ${(t.position.exitReason ?? "closed").toLowerCase()}`, tone: pnlTone(t.position.realizedPnl) };
}

export function FuturesAutoPilot() {
  const { data, isError } = useGetFuturesAutoPilotQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const [save, { isLoading: saving }] = useSetFuturesAutoPilotMutation();
  const [error, setError] = useState<string | null>(null);
  if (isError) return null;
  const set = async (patch: { enabled?: boolean; includeResearch?: boolean }) => {
    setError(null);
    try { await save(patch).unwrap(); } catch (e) { setError((e as { message?: string })?.message ?? "Couldn't save"); }
  };
  const on = !!data?.enabled;

  return (
    <section className="card mb-4 p-4" aria-label="Futures auto-pilot">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 flex items-center gap-2 text-base font-bold"><Bot size={18} className="text-primary" aria-hidden />Auto-pilot <span className="rounded bg-surface-sunken px-1.5 py-0.5 text-2xs font-semibold text-ink-muted">paper only</span></h2>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" role="switch" aria-label="Futures auto-pilot" checked={on} disabled={!data || saving} onChange={(e) => void set({ enabled: e.target.checked })} />
          {on ? "On" : "Off"}
        </label>
      </div>
      <p className="m-0 mt-2 text-sm text-ink-muted">
        When it&apos;s on, it buys or sells futures <strong>in this practice account</strong> on each Futures Radar signal, using the signal&apos;s stop-loss and target, and exits at the signal&apos;s time limit. It never places a real order.
      </p>
      {on && data && data.capital === null && (
        <p className="m-0 mt-2 text-sm text-loss" role="alert">Set your trading capital in <Link to="/preferences" className="underline">Preferences</Link>. Without it the auto-pilot can&apos;t size a trade, so it won&apos;t place any.</p>
      )}
      {on && data && (
        <p className="m-0 mt-2 text-2xs text-ink-faint">
          Size: up to {data.riskPerTradePct}% of your capital at risk per trade - kept lower than your own setting because it trades without asking you. No trade if one lot doesn&apos;t fit. It only buys while the price is inside the signal&apos;s entry zone, and each signal is tried once.
          The radar only issues a signal when a strategy has passed its backtest, so some days it places nothing.
        </p>
      )}
      {on && (
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!data?.includeResearch} disabled={saving} onChange={(e) => void set({ includeResearch: e.target.checked })} />
          Also trade research setups (strategy not proven yet - for testing only)
        </label>
      )}
      {error && <p className="m-0 mt-2 text-sm text-loss" role="alert">{error}</p>}

      {data && data.trades.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm" aria-label="Auto-pilot trades">
            <thead><tr className="text-left text-2xs text-ink-faint"><th className="py-1 pr-3">When</th><th className="pr-3">Contract</th><th className="pr-3">Side</th><th className="pr-3">Entry</th><th className="pr-3">Stop</th><th className="pr-3">Target</th><th>Result</th></tr></thead>
            <tbody>
              {data.trades.slice(0, 10).map((t) => {
                const o = outcome(t);
                return (
                  <tr key={t.orderId} className="border-t border-border">
                    <td className="py-1 pr-3 text-ink-muted">{time(t.at)}</td>
                    <td className="pr-3">{t.symbol}{t.research && <span className="ml-1 rounded bg-surface-sunken px-1 text-2xs text-ink-muted">research</span>}</td>
                    <td className="pr-3">{t.side} {t.lots}</td>
                    <td className="pr-3 tabular-nums">{inr(t.fillPrice)}</td>
                    <td className="pr-3 tabular-nums">{inr(t.stopLoss)}</td>
                    <td className="pr-3 tabular-nums">{inr(t.target)}</td>
                    <td className={o.tone}>{o.text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {on && data && data.trades.length === 0 && <p className="m-0 mt-3 text-2xs text-ink-faint">No auto-pilot trades yet.</p>}
      {on && data && data.waiting.length > 0 && (
        <p className="m-0 mt-2 text-2xs text-ink-faint">Last skipped: {data.waiting[data.waiting.length - 1].reason}</p>
      )}
    </section>
  );
}
