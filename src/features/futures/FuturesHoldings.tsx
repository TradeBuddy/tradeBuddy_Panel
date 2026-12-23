import { useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, LogOut } from "lucide-react";
import { useCancelPaperOrderMutation, useClosePaperPositionMutation, useGetPaperAccountQuery, useGetPaperHistoryQuery, useGetPaperOrdersQuery } from "../../api/futuresApi";
import { FuturesAutoPilot } from "./FuturesAutoPilot";
import { inr, pnlTone, rupees } from "./FuturesGuard";

/**
 * Current Holdings → Futures: the futures paper account in one place - open positions (with Exit), pending orders
 * (with Cancel) and recently closed trades. Virtual money; no broker orders.
 */

function Tile({ title, value, tone = "text-ink", sub }: { title: string; value: string; tone?: string; sub: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3 shadow-sm">
      <span className="block text-2xs font-semibold uppercase tracking-wide text-ink-faint">{title}</span>
      <strong className={`block text-lg font-bold tabular-nums ${tone}`}>{value}</strong>
      <span className="text-2xs text-ink-faint">{sub}</span>
    </div>
  );
}

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

export function FuturesHoldings() {
  const { data, isLoading, isError } = useGetPaperAccountQuery(undefined, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const { data: orders } = useGetPaperOrdersQuery(undefined, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const { data: history } = useGetPaperHistoryQuery();
  const [closePosition, { isLoading: closing }] = useClosePaperPositionMutation();
  const [cancelOrder] = useCancelPaperOrderMutation();
  const [error, setError] = useState<string | null>(null);
  const pending = (orders ?? []).filter((o) => o.status === "PENDING" || o.status === "PARTIALLY_FILLED");
  const closed = (history ?? []).slice(0, 20);

  if (isLoading) return <p className="text-sm text-ink-muted">Loading futures holdings…</p>;
  if (isError || !data) return <p className="text-sm text-loss" role="alert">Futures paper trading isn&apos;t available right now.</p>;
  const a = data.account;
  const exit = async (id: string) => {
    setError(null);
    try { await closePosition(id).unwrap(); } catch (e) { setError((e as { message?: string })?.message ?? "Couldn't exit"); }
  };

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Futures holdings summary">
        <Tile title="Open positions" value={String(data.positions.length)} sub={pending.length ? `${pending.length} pending order${pending.length === 1 ? "" : "s"}` : "no pending orders"} />
        <Tile title="Open P&L" value={rupees(a.unrealized)} tone={pnlTone(a.unrealized)} sub={a.unpricedPositions ? `${a.unpricedPositions} without a fresh price` : "marked at the live price"} />
        <Tile title="Today's P&L" value={rupees(a.todayPnl)} tone={pnlTone(a.todayPnl)} sub={`${a.closedTrades} closed trade${a.closedTrades === 1 ? "" : "s"} in total`} />
        <Tile title="Virtual account" value={rupees(a.equity)} sub={`margin used ${rupees(a.blockedMargin)} · free ${rupees(a.available)}`} />
      </div>
      <FuturesAutoPilot />
      {error && <p className="mb-3 text-sm text-loss" role="alert">{error}</p>}

      {data.positions.length === 0 ? (
        <div className="mb-4 rounded-lg border border-border bg-surface p-6 text-center">
          <Briefcase size={18} className="mx-auto text-ink-faint" aria-hidden />
          <p className="mt-2 text-sm text-ink-muted">No open futures positions.</p>
          <p className="mt-1 text-2xs text-ink-faint">Use <strong>Trade</strong> on the <Link to="/futures/radar" className="text-primary hover:underline">Futures Radar</Link> or a stock&apos;s page under <Link to="/futures" className="text-primary hover:underline">Futures</Link>.</p>
        </div>
      ) : (
        <section className="card mb-4 overflow-x-auto p-0" aria-label="Open futures positions">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">
                <th className="px-3 py-2">Contract</th><th className="px-3 py-2">Side</th><th className="px-3 py-2 text-right">Lots</th><th className="px-3 py-2 text-right">Avg price</th>
                <th className="px-3 py-2 text-right">Now</th><th className="px-3 py-2 text-right">Stop / target</th><th className="px-3 py-2 text-right">P&L</th><th className="px-3 py-2">Expiry</th><th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.positions.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2"><Link to={`/futures/stock/${encodeURIComponent(p.underlying)}`} className="font-bold text-ink no-underline hover:text-primary">{p.underlying}</Link><div className="text-2xs text-ink-faint">{p.tradingSymbol}</div></td>
                  <td className={`px-3 py-2 font-bold ${p.direction === "LONG" ? "text-profit" : "text-loss"}`}>{p.direction === "LONG" ? "BUY" : "SELL"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{p.lots} <span className="text-2xs text-ink-faint">({p.quantity})</span></td>
                  <td className="px-3 py-2 text-right tabular-nums">{inr(p.avgEntryPrice)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{inr(p.ltp ?? p.mark)}</td>
                  <td className="px-3 py-2 text-right tabular-nums"><span className="text-loss">{inr(p.stopLoss)}</span> / <span className="text-profit">{inr(p.target)}</span></td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${pnlTone(p.totalPnl)}`}>{rupees(p.totalPnl)}</td>
                  <td className="px-3 py-2 text-xs">{p.expiry}<div className="text-2xs text-ink-faint">{p.tradingDaysToExpiry} trading days</div></td>
                  <td className="px-3 py-2"><button type="button" className="card-action card-action-close" disabled={closing} onClick={() => exit(p.id)} aria-label={`Exit ${p.tradingSymbol}`}><LogOut size={12} aria-hidden /> Exit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {pending.length > 0 && (
        <section className="card mb-4 p-4" aria-label="Pending futures orders">
          <h2 className="m-0 mb-2 text-sm font-bold text-ink">Pending orders</h2>
          <ul className="m-0 list-none space-y-1 p-0 text-sm">
            {pending.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2">
                <span><strong className={o.side === "BUY" ? "text-profit" : "text-loss"}>{o.side}</strong> {o.lots} lot · {o.tradingSymbol} · {o.orderType}{o.limitPrice ? ` @ ${inr(Number(o.limitPrice))}` : ""} · {o.status === "PARTIALLY_FILLED" ? `${o.filledQty} filled` : "waiting"}</span>
                <button type="button" className="sb-btn sb-btn-outline text-2xs" onClick={() => cancelOrder(o.id)}>Cancel</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {closed.length > 0 && (
        <section className="card overflow-x-auto p-0" aria-label="Closed futures trades">
          <h2 className="m-0 px-4 pt-3 text-sm font-bold text-ink">Closed trades</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-ink-faint">
                <th className="px-3 py-2">Contract</th><th className="px-3 py-2">Side</th><th className="px-3 py-2 text-right">Entry → exit</th><th className="px-3 py-2">Why it closed</th><th className="px-3 py-2 text-right">Net P&L</th><th className="px-3 py-2">Closed</th>
              </tr>
            </thead>
            <tbody>
              {closed.map((h) => (
                <tr key={h.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 font-semibold">{h.underlying}<div className="text-2xs text-ink-faint">{h.tradingSymbol} · {h.lots} lot</div></td>
                  <td className={`px-3 py-2 font-bold ${h.direction === "LONG" ? "text-profit" : "text-loss"}`}>{h.direction === "LONG" ? "BUY" : "SELL"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{inr(h.entryPrice)} → {inr(h.exitPrice)}</td>
                  <td className="px-3 py-2 text-xs">{h.exitReason ?? "—"}</td>
                  <td className={`px-3 py-2 text-right font-semibold tabular-nums ${pnlTone(h.netPnl)}`}>{rupees(h.netPnl)}</td>
                  <td className="px-3 py-2 text-xs">{time(h.closedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="mt-3 text-2xs text-ink-faint">Futures holdings are paper trades (virtual money) - stops and targets exit automatically at the live price. <Link to="/futures/paper" className="text-primary hover:underline">Full paper account</Link></p>
    </div>
  );
}
