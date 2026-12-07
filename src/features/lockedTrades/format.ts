import type { AlertSeverity, DisplayStatus, LockKind, LockedTradeDto, MonitorStatus, PnlKind, RecommendationAction, StrategyLegDto, TradeState } from "../../api/types";

export const label = (value: string) => value.split("_").map((word) => (word ? word[0] + word.slice(1).toLowerCase() : word)).join(" ");

export const money = (value: number | null | undefined, digits = 0) =>
  value === null || value === undefined ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);

export const signedMoney = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${value > 0 ? "+" : ""}${money(value)}`);

export const price = (value: number | null | undefined) => (value === null || value === undefined ? "—" : value.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

export const dateTime = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

export const timeAgo = (iso: string | null | undefined, now = Date.now()) => {
  if (!iso) return "never";
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86_400)}d ago`;
};

/** Time to 15:30 IST on the given expiry date. */
export function timeToExpiry(expiry: string, now = Date.now()): string {
  if (!expiry) return "no expiry";
  const ms = new Date(`${expiry.slice(0, 10)}T10:00:00.000Z`).getTime() - now;
  if (ms <= 0) return "expired";
  const hours = ms / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(ms / 60_000))}m left`;
  if (hours < 48) return `${Math.round(hours)}h left`;
  return `${Math.round(hours / 24)}d left`;
}

export const STATUS_META: Record<MonitorStatus, { label: string; tone: "good" | "bad" | "warn" | "muted" | "info" }> = {
  MONITORING: { label: "Monitoring", tone: "info" },
  IMPROVING: { label: "Opportunity improving", tone: "good" },
  PROFIT_TARGET_REACHED: { label: "Profit target reached", tone: "good" },
  WEAKENING: { label: "Strategy weakening", tone: "warn" },
  REVIEW_REQUIRED: { label: "Review required", tone: "bad" },
  INVALID: { label: "Strategy invalid", tone: "bad" },
  EXPIRY_APPROACHING: { label: "Expiry approaching", tone: "warn" },
  DATA_STALE: { label: "Data stale", tone: "warn" },
  PAUSED: { label: "Monitoring paused", tone: "muted" },
  EXPIRED: { label: "Expired", tone: "muted" },
  CLOSED: { label: "Closed", tone: "muted" },
  ARCHIVED: { label: "Archived", tone: "muted" },
};

/** The trade card's badge - four states; the detailed monitorStatus stays available as secondary detail. */
export const DISPLAY_META: Record<DisplayStatus, { label: string; tone: "good" | "bad" | "warn" | "muted" | "info" }> = {
  ACTIVE: { label: "Active", tone: "muted" },
  TARGET_REACHED: { label: "Target reached", tone: "good" },
  REVIEW_REQUIRED: { label: "Review now", tone: "bad" },
  CLOSED: { label: "Closed", tone: "muted" },
};

/** The server's badge, or the same mapping for a server that predates it. */
export function displayStatusOf(trade: Pick<LockedTradeDto, "displayStatus" | "monitorStatus" | "tradeState">): DisplayStatus {
  if (trade.displayStatus) return trade.displayStatus;
  if (trade.tradeState === "EXITED") return "CLOSED";
  switch (trade.monitorStatus) {
    case "PROFIT_TARGET_REACHED":
      return "TARGET_REACHED";
    case "REVIEW_REQUIRED":
    case "INVALID":
      return "REVIEW_REQUIRED";
    case "EXPIRED":
    case "CLOSED":
    case "ARCHIVED":
      return "CLOSED";
    default:
      return "ACTIVE";
  }
}

export const TONE_CLASS: Record<"good" | "bad" | "warn" | "muted" | "info", string> = {
  good: "bg-profit-soft text-profit border-profit/30",
  bad: "bg-loss-soft text-loss border-loss/30",
  warn: "bg-warn-soft text-warn border-warn/40",
  muted: "bg-surface-alt text-ink-muted border-border",
  info: "bg-primary-soft text-primary border-primary/30",
};

export const STATE_LABEL: Record<TradeState, string> = { IDEA: "On watchlist", ENTERED: "Holding", EXITED: "Closed position" };

/** The wording that keeps simulated, estimated and realized money apart. */
export const PNL_KIND_LABEL: Record<PnlKind, string> = {
  SIMULATED: "Simulated P&L",
  ESTIMATED: "Estimated P&L",
  VERIFIED_UNREALIZED: "Unrealized P&L (broker-verified)",
  REALIZED: "Realized P&L",
};

/**
 * The one P&L to lead with: what closing now at bid/ask, after charges, would give - the figure the exit rules
 * (stop, target, runway) use. Older servers don't send it, so their headline figure stands in.
 */
export const rulesPnl = (trade: Pick<LockedTradeDto, "pnl">) =>
  trade.pnl.pnlNetExecutable !== undefined ? trade.pnl.pnlNetExecutable : trade.pnl.value;

/**
 * What buying and selling straight back costs for one lot of these legs: the full bid/ask spread of each leg. A new
 * position shows about this much below ₹0 before the market has moved at all. Null without a usable quote on a leg.
 */
export function startingSpreadCost(legs: Array<Pick<StrategyLegDto, "optionType" | "bid" | "ask" | "lotSize">>): number | null {
  let total = 0;
  for (const leg of legs) {
    if (leg.optionType === "EQ") continue;
    if (leg.bid === null || leg.ask === null || leg.ask < leg.bid) return null;
    total += (leg.ask - leg.bid) * leg.lotSize;
  }
  return Math.round(total);
}

/**
 * The cost of getting in and out of this position as it was locked: the spread at lock for the open lots, plus
 * charges. Null when the lock recorded no usable quotes.
 */
export function entryCost(trade: Pick<LockedTradeDto, "pnl" | "snapshot" | "lots" | "exitedLots">): number | null {
  const legs = trade.snapshot?.legs;
  if (!legs?.length) return null;
  const spread = startingSpreadCost(legs);
  if (spread === null) return null;
  const openLots = Math.max(0, trade.lots - trade.exitedLots);
  return Math.round(spread * openLots + (trade.pnl.costs?.charges ?? 0));
}

/**
 * A close-now minus no bigger than the cost of getting in and out: the market hasn't moved against the position,
 * it is just a new trade that has paid its spread. Shown neutral, as the entry cost - not red, as a loss.
 * (A 10% margin absorbs spreads that have widened a little since the lock.)
 */
export function onlyEntryCost(trade: Pick<LockedTradeDto, "pnl" | "snapshot" | "lots" | "exitedLots">, pnl: number | null = rulesPnl(trade)): boolean {
  const cost = entryCost(trade);
  return pnl !== null && cost !== null && cost > 0 && pnl < 0 && pnl >= -cost * 1.1;
}

/**
 * How the market move becomes the close-now figure: the move at mid, minus the spread to cross on exit (and on
 * entry, for an idea), minus charges. Null when there is nothing to explain (no costs sent, or they add up to ₹0).
 */
export function pnlBreakdown(trade: Pick<LockedTradeDto, "pnl">): Array<{ label: string; value: number }> | null {
  const { value, pnlNetExecutable: net, costs } = trade.pnl;
  if (value === null || net === null || net === undefined || !costs || Math.abs(value - net) < 1) return null;
  const parts = [
    { label: "Market move", value },
    ...(costs.entrySpread ? [{ label: "Entry spread", value: -costs.entrySpread }] : []),
    ...(costs.exitSpread ? [{ label: "Exit spread", value: -costs.exitSpread }] : []),
    ...(costs.charges ? [{ label: "Charges", value: -costs.charges }] : []),
  ];
  return parts.length > 1 ? parts : null;
}

/**
 * The monitor's "all quiet" line carries its own P&L, taken at its last pass and on a different basis
 * ("Estimated P&L -₹342 (…) - conditions unchanged"). Next to the card's own figure it reads as a contradiction,
 * so that line drops the number; every other reason is shown as written.
 */
export const plainStatus = (reason: string) =>
  /^[a-z ()-]*P&L\s.*\s-\sconditions unchanged$/i.test(reason) ? "Conditions unchanged since entry - holding to plan." : reason;

export const SEVERITY_ORDER: AlertSeverity[] = ["INFO", "WARNING", "HIGH", "CRITICAL"];
export const SEVERITY_CLASS: Record<AlertSeverity, string> = {
  INFO: "border-l-primary",
  WARNING: "border-l-warn",
  HIGH: "border-l-loss",
  CRITICAL: "border-l-loss bg-loss-soft",
};
export const SEVERITY_TEXT: Record<AlertSeverity, string> = { INFO: "text-primary", WARNING: "text-warn", HIGH: "text-loss", CRITICAL: "text-loss" };

export const legText = (leg: Pick<StrategyLegDto, "action" | "optionType" | "strike">) => (leg.optionType === "EQ" ? `${leg.action} shares` : `${leg.action} ${leg.strike.toLocaleString("en-IN")} ${leg.optionType}`);

/** Same identity the backend uses: symbol, strategy, and every leg - order-independent. */
export function structureKey(symbol: string, strategy: string, legs: Array<Pick<StrategyLegDto, "action" | "optionType" | "strike" | "expiry">>): string {
  const parts = legs.map((leg) => `${leg.action}:${leg.optionType}:${leg.strike}:${String(leg.expiry).slice(0, 10)}`).sort();
  return `${symbol.toUpperCase()}|${strategy}|${parts.join(",")}`;
}

export const apiError = (error: unknown, fallback: string) => {
  const e = error as { message?: string; data?: { message?: string } } | undefined;
  return e?.message ?? e?.data?.message ?? fallback;
};

/** Ratios (reward/risk) to two decimals - never a raw float. */
export const ratio = (value: number | null | undefined) => (value === null || value === undefined || !Number.isFinite(value) ? "—" : value.toFixed(2));

/** "+0.42%" style change between two values, or null when either is missing. */
export function percentChange(from: number | null | undefined, to: number | null | undefined): number | null {
  if (from === null || from === undefined || to === null || to === undefined || from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

export const TONE_BORDER: Record<"good" | "bad" | "warn" | "muted" | "info", string> = {
  good: "border-l-profit",
  bad: "border-l-loss",
  warn: "border-l-warn",
  muted: "border-l-border-strong",
  info: "border-l-primary",
};

export const SEVERITY_PILL: Record<AlertSeverity, string> = {
  INFO: "bg-primary-soft text-primary",
  WARNING: "bg-warn-soft text-warn",
  HIGH: "bg-loss-soft text-loss",
  CRITICAL: "bg-loss text-white",
};

/** Statuses that need the user's eye, most urgent first. */
export const ATTENTION_ORDER: MonitorStatus[] = ["INVALID", "REVIEW_REQUIRED", "PROFIT_TARGET_REACHED", "DATA_STALE", "EXPIRY_APPROACHING", "WEAKENING"];

/** What to do about each attention status - short enough for a chip. */
export const ATTENTION_ACTION: Partial<Record<MonitorStatus, string>> = {
  INVALID: "setup no longer valid - review",
  REVIEW_REQUIRED: "review now",
  PROFIT_TARGET_REACHED: "target reached - review",
  DATA_STALE: "prices stale - check your broker app",
  EXPIRY_APPROACHING: "expiry close - decide",
  WEAKENING: "weakening - check",
};

const URGENT_SEVERITIES: AlertSeverity[] = ["HIGH", "CRITICAL"];

/**
 * Only what calls for a decision: a review (exit rules, invalidation, risk), a reached target, an urgent
 * alert, or stale prices on a position you actually hold. Advisory reads (weakening, expiry approaching)
 * stay on the trade itself.
 */
export function needsAttention(trade: Pick<LockedTradeDto, "displayStatus" | "monitorStatus" | "tradeState" | "pendingSeverity" | "dataStale">): boolean {
  const badge = displayStatusOf(trade);
  return badge === "REVIEW_REQUIRED" || badge === "TARGET_REACHED" || (trade.tradeState === "ENTERED" && trade.dataStale) || (trade.pendingSeverity !== null && URGENT_SEVERITIES.includes(trade.pendingSeverity));
}

export function attentionRank(trade: Pick<LockedTradeDto, "monitorStatus" | "pendingSeverity">): number {
  const index = ATTENTION_ORDER.indexOf(trade.monitorStatus);
  return (trade.pendingSeverity === "CRITICAL" ? -10 : 0) + (index === -1 ? ATTENTION_ORDER.length : index);
}

/** The monitor's suggestion - decision support, never an order. */
export const RECOMMENDATION_META: Record<RecommendationAction, { label: string; tone: "good" | "bad" | "warn" | "muted" | "info" }> = {
  HOLD: { label: "Hold / monitor", tone: "info" },
  EXIT: { label: "Exit - the plan says close", tone: "bad" },
  BOOK_FULL: { label: "Book full profit", tone: "good" },
  PROTECT_PROFIT: { label: "Protect profit", tone: "warn" },
  BOOK_PARTIAL: { label: "Book partial profit", tone: "good" },
  REVIEW_EXIT: { label: "Review exit", tone: "warn" },
  COMPARE_ALTERNATIVES: { label: "Compare alternatives", tone: "info" },
  RISK_WARNING: { label: "Risk warning", tone: "bad" },
  EXPIRY_WARNING: { label: "Expiry warning", tone: "warn" },
  INVALIDATED: { label: "Thesis invalidated", tone: "bad" },
  NO_DATA: { label: "No fresh data", tone: "muted" },
};

/** The same calls for a locked idea you haven't traded: nothing to exit or book - only whether to enter. */
export const IDEA_RECOMMENDATION_META: Record<RecommendationAction, { label: string; tone: "good" | "bad" | "warn" | "muted" | "info" }> = {
  HOLD: { label: "Still valid", tone: "info" },
  EXIT: { label: "No longer valid - don't enter", tone: "bad" },
  BOOK_FULL: { label: "Move already happened - don't chase", tone: "muted" },
  PROTECT_PROFIT: { label: "Move faded - re-check", tone: "warn" },
  BOOK_PARTIAL: { label: "Move already happened - don't chase", tone: "muted" },
  REVIEW_EXIT: { label: "Weakening - wait", tone: "warn" },
  COMPARE_ALTERNATIVES: { label: "A different setup qualifies", tone: "info" },
  RISK_WARNING: { label: "Turned against you - don't enter", tone: "bad" },
  EXPIRY_WARNING: { label: "Close to expiry", tone: "warn" },
  INVALIDATED: { label: "Invalidated - don't enter", tone: "bad" },
  NO_DATA: { label: "No fresh data", tone: "muted" },
};

/** `tradeState` IDEA uses the idea wording - "Exit" on something never entered is wrong. */
export function recommendationMeta(action: string | null | undefined, tradeState?: TradeState | null) {
  const table = tradeState === "IDEA" ? IDEA_RECOMMENDATION_META : RECOMMENDATION_META;
  return (action && table[action as RecommendationAction]) || null;
}

/** Recommendations that ask for something to be done in the broker now. */
export const ACT_NOW = new Set<string>(["EXIT", "INVALIDATED", "PROTECT_PROFIT", "BOOK_FULL", "BOOK_PARTIAL"]);

/** An alert that needs the user to act on a position they hold - it opens the action popup instead of a corner toast. */
export const isActionAlert = (alert: { tradeState?: TradeState | null; recommendation?: string | null; severity: AlertSeverity; resolvedAt?: string | null }) =>
  alert.tradeState === "ENTERED" && !!alert.recommendation && ACT_NOW.has(alert.recommendation) && alert.severity !== "INFO" && !alert.resolvedAt;

/** The action popup's headline: what to do, in plain words. */
export const ACTION_COPY: Record<string, { title: string; why: string; tone: "good" | "bad" | "warn" }> = {
  EXIT: { title: "Exit now", why: "A rule of the plan you locked says close this position.", tone: "bad" },
  INVALIDATED: { title: "Exit - the reason for this trade is gone", why: "What this trade was betting on no longer holds.", tone: "bad" },
  PROTECT_PROFIT: { title: "Protect your profit - close now", why: "The gain is slipping away. Close to keep what is left.", tone: "warn" },
  BOOK_FULL: { title: "Book your full profit", why: "Most of what this trade can make is already made.", tone: "good" },
  BOOK_PARTIAL: { title: "Book part of your profit", why: "Target 1 is reached. Bank part of it and let the rest run on a trailing floor.", tone: "good" },
};

export interface CloseStep {
  /** "Buy back" a sold leg, "Sell" a bought one. */
  verb: "Buy back" | "Sell";
  instrument: string;
  lots: number;
  quantity: number;
  /** The price it would fill near now: the ask to buy back, the bid to sell. */
  near: number | null;
}

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });

/**
 * The broker orders that close `lots` of every leg alike. Sold legs come first: buying them back before selling
 * the bought legs never leaves a short option uncovered.
 */
export function closeSteps(trade: Pick<LockedTradeDto, "legs" | "lotSize" | "underlyingSymbol" | "current">, lots: number): CloseStep[] {
  const steps = trade.legs.map((leg, i): CloseStep & { order: number } => {
    const q = trade.current?.legs[i];
    const buyBack = leg.action === "SELL";
    const instrument = leg.optionType === "EQ" ? `${trade.underlyingSymbol} shares` : `${trade.underlyingSymbol} ${shortDate(leg.expiry)} ${leg.strike.toLocaleString("en-IN")} ${leg.optionType}`;
    return { verb: buyBack ? "Buy back" : "Sell", instrument, lots, quantity: lots * trade.lotSize, near: (buyBack ? q?.ask : q?.bid) ?? null, order: buyBack ? 0 : 1 };
  });
  return steps.sort((a, b) => a.order - b.order).map(({ order: _order, ...step }) => step);
}

/** "Short Call · leg of Bull Call Spread", "Stock · long", or the strategy name. */
export function lockTitle(trade: { strategy: string; lockKind?: LockKind | null; sourceStrategy?: string | null }): string {
  if (trade.lockKind === "LEG") return `${label(trade.strategy)} · leg of ${label(trade.sourceStrategy ?? "strategy")}`;
  if (trade.lockKind === "STOCK") return trade.strategy === "CASH_EQUITY_SHORT" ? "Stock · short" : "Stock · long";
  return label(trade.strategy);
}

export const percent = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${Math.round(value)}%`);

/**
 * A single bought option's "maximum profit" is the stock going to zero (or to infinity): a theoretical bound, not
 * a number to plan with. Shown as open-ended, and no reward/risk ratio is built on it.
 */
export function openEndedProfit(trade: Pick<LockedTradeDto, "strategy" | "maxProfit" | "maxLoss">): boolean {
  if (trade.strategy === "LONG_CALL" || trade.strategy === "LONG_PUT") return true;
  return trade.maxProfit !== null && trade.maxLoss !== null && trade.maxLoss > 0 && trade.maxProfit > 20 * trade.maxLoss;
}
