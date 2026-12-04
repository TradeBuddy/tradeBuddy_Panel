import type { ExitPlanDto, StrategyLegDto } from "../api/types";

/** Same 10% the backend warns at when a recorded fill is this far from the planned entry. */
const ENTRY_DRIFT = 0.1;
const TICK = 0.05;
const toTick = (price: number) => Math.round(price / TICK) * TICK;
const rupees = (price: number) => `₹${toTick(price).toFixed(2).replace(/\.00$/, "")}`;

/**
 * The orders to place this setup in a broker app: bought (hedge) legs first - the broker then blocks less
 * margin for the sold ones - with quantity, a limit to start at (the mid) and the worst price to accept,
 * plus the net credit/debit below which the plan's numbers stop holding. Nothing here places an order.
 */
export function EntryTicket({ legs, plan, lots = 1 }: { legs: StrategyLegDto[]; plan?: ExitPlanDto; lots?: number }) {
  const options = legs.filter((leg) => leg.optionType !== "EQ");
  const priced = options.every((leg) => leg.bid !== null && leg.ask !== null && leg.bid > 0 && leg.ask >= leg.bid);
  if (options.length === 0 || !priced) return null;
  const ordered = [...options].sort((a, b) => (a.action === "BUY" ? 0 : 1) - (b.action === "BUY" ? 0 : 1));
  const units = (leg: StrategyLegDto) => lots * leg.lotSize;
  const credit = plan?.kind === "CREDIT";
  const walkAway = plan ? toTick(credit ? plan.entryPerUnit * (1 - ENTRY_DRIFT) : plan.entryPerUnit * (1 + ENTRY_DRIFT)) : null;
  return (
    <section className="mt-3 rounded-md border border-border bg-surface-alt p-3" aria-label="How to place it">
      <p className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">How to place it in your broker app</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-ink">
        {ordered.map((leg, i) => {
          const mid = (leg.bid! + leg.ask!) / 2;
          const buy = leg.action === "BUY";
          return (
            <li key={`${leg.instrumentKey}-${i}`} className="tabular-nums">
              <strong className={buy ? "text-profit" : "text-loss"}>{leg.action}</strong> {units(leg)} × {leg.symbol} - limit {rupees(mid)}, {buy ? "pay at most" : "accept at least"} {rupees(buy ? leg.ask! : leg.bid!)}
            </li>
          );
        })}
      </ol>
      {walkAway !== null && plan && (
        <p className="mt-1.5 text-2xs text-ink-muted">
          Planned {credit ? "credit" : "cost"} {rupees(plan.entryPerUnit)} per unit. {credit ? `If you can't receive at least ${rupees(walkAway)}` : `If it costs more than ${rupees(walkAway)}`} per unit, skip it - the target and risk limit were set for this price.
        </p>
      )}
      <p className="mt-1 text-2xs text-ink-faint">{options.some((leg) => leg.action === "BUY") && options.some((leg) => leg.action === "SELL") ? "Bought leg first: the broker then blocks less margin for the sold one. " : ""}After it fills, tap "I already placed it" and enter your fill prices so the P&amp;L tracks your real trade.</p>
    </section>
  );
}
