import type { LockedTradeDto } from "../../api/types";
import { entryCost, needsAttention, rulesPnl } from "./format";

const FINAL = new Set(["EXPIRED", "CLOSED", "ARCHIVED"]);

/** Still live: not expired, closed or archived. */
export const isLive = (trade: Pick<LockedTradeDto, "monitorStatus">) => !FINAL.has(trade.monitorStatus);

/** A position you recorded as bought and still hold. */
export const isHolding = (trade: Pick<LockedTradeDto, "monitorStatus" | "tradeState">) => trade.tradeState === "ENTERED" && isLive(trade);

/** A locked setup you are watching but have not bought. */
export const isLockedIdea = (trade: Pick<LockedTradeDto, "monitorStatus" | "tradeState">) => trade.tradeState === "IDEA" && isLive(trade);

export const openLots = (trade: Pick<LockedTradeDto, "lots" | "exitedLots">) => trade.lots - trade.exitedLots;

export interface HoldingTotals {
  count: number;
  /** The minus in `pnl` is no more than the positions' entry cost (spread & charges) - the market hasn't moved against them. */
  entryOnly: boolean;
  /** What closing the positions with fresh prices would give now (bid/ask, after charges); null when none has one. */
  pnl: number | null;
  /** Positions left out of `pnl` (no fresh prices). */
  unpriced: number;
  /** Most you can lose across them; null when any one is uncapped. */
  maxLoss: number | null;
  /** Premium paid on debit positions / received on credit positions. */
  paid: number;
  received: number;
  attention: number;
  /** The priced values are from the last session (market closed), not live. */
  atClose: boolean;
}

/** Totals over open holdings - estimated money only, never mixed with simulated ideas. */
export function holdingTotals(trades: LockedTradeDto[]): HoldingTotals {
  const open = trades.filter(isHolding);
  const priced = open.filter((t) => rulesPnl(t) !== null && (t.pnl.kind === "ESTIMATED" || t.pnl.kind === "VERIFIED_UNREALIZED"));
  const premium = (t: LockedTradeDto) => t.entryNetPerUnit * t.lotSize * openLots(t);
  return {
    count: open.length,
    pnl: priced.length ? priced.reduce((sum, t) => sum + (rulesPnl(t) as number), 0) : null,
    unpriced: open.length - priced.length,
    maxLoss: open.some((t) => t.maxLoss === null) ? null : open.reduce((sum, t) => sum + (t.maxLoss as number) * openLots(t), 0),
    paid: open.reduce((sum, t) => sum + Math.max(0, -premium(t)), 0),
    received: open.reduce((sum, t) => sum + Math.max(0, premium(t)), 0),
    attention: open.filter(needsAttention).length,
    atClose: priced.length > 0 && priced.every((t) => t.pnl.atClose === true),
    entryOnly: (() => {
      const pnl = priced.reduce((sum, t) => sum + (rulesPnl(t) as number), 0);
      const costs = priced.map(entryCost);
      if (!priced.length || costs.some((c) => c === null)) return false;
      const cost = costs.reduce<number>((sum, c) => sum + (c as number), 0);
      return cost > 0 && pnl < 0 && pnl >= -cost * 1.1;
    })(),
  };
}

export interface IdeaTotals {
  count: number;
  /** Simulated P&L of the ideas with prices; null when none has one. */
  simulated: number | null;
  attention: number;
}

/** Totals over locked ideas - simulated, not portfolio money. */
export function ideaTotals(trades: LockedTradeDto[]): IdeaTotals {
  const ideas = trades.filter(isLockedIdea);
  const priced = ideas.filter((t) => t.pnl.value !== null && t.pnl.kind === "SIMULATED");
  return {
    count: ideas.length,
    simulated: priced.length ? priced.reduce((sum, t) => sum + (t.pnl.value as number), 0) : null,
    attention: ideas.filter(needsAttention).length,
  };
}
