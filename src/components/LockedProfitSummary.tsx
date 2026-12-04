import type { LockedTradeDto } from "../api/types";
import { money, openEndedProfit, signedMoney } from "../features/lockedTrades/format";

/** Frozen estimates stay visible alongside the separately labelled live P&L. */
export function LockedProfitSummary({ trade }: { trade: LockedTradeDto }) {
  const edge = trade.snapshot?.expectedEdge?.netEdge;
  return (
    <section className="mt-3 rounded-md border border-border bg-surface-alt p-3" aria-label="Profit estimates at lock">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
        <div><span className="block text-ink-faint">Potential max profit / lot</span><strong className="text-ink">{trade.maxProfit == null ? "Open-ended / unavailable" : openEndedProfit(trade) ? "Large - if the price moves far" : money(trade.maxProfit)}</strong></div>
        <div><span className="block text-ink-faint">Maximum loss / lot</span><strong className="text-ink">{trade.maxLoss == null ? "Unbounded / unavailable" : money(trade.maxLoss)}</strong></div>
        <div><span className="block text-ink-faint">Model expected profit / lot at lock</span><strong className="text-ink">{edge == null ? "Not recorded" : signedMoney(edge)}</strong></div>
      </div>
      <p className="mt-2 text-2xs text-ink-muted">Estimates saved at lock, after estimated costs where available. P&amp;L is shown separately and measures movement from your lock or recorded entry price. Locking an idea does not earn this profit.</p>
    </section>
  );
}
