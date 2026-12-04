import type { RankedOpportunityDto, StrategyType, TrackRecordDto, TraderType } from "../../api/types";
import { chanceOf } from "../../utils/holdingOutlook";

/**
 * What a trader needs to decide from the radar table without opening the detail page: one plain verdict,
 * the trade itself, the money at risk against the money to make, and how long the signal has been live.
 * Pure helpers - the page and its tests share them.
 */

export type Verdict = "BEST" | "GOOD" | "WEAK";
export type Lean = "BULLISH" | "BEARISH" | "RANGE" | "BIG_MOVE" | "HEDGE";

export const VERDICT_LABEL: Record<Verdict, string> = { BEST: "Best", GOOD: "Good", WEAK: "Weak" };
export const LEAN_LABEL: Record<Lean, string> = { BULLISH: "Bullish", BEARISH: "Bearish", RANGE: "Range-bound", BIG_MOVE: "Big move", HEDGE: "Hedge" };
const VERDICT_ORDER: Verdict[] = ["WEAK", "GOOD", "BEST"];

/**
 * The verdict is the five-factor grade (direction, risk/reward, confidence, liquidity, expected profit after
 * costs) in plain words. Model fit is not part of it: a high fit only says the strategy suits the market.
 */
export function verdictOf(opp: RankedOpportunityDto): { verdict: Verdict; why: string } {
  const level = opp.grade?.level ?? opp.confidenceLevels?.overall ?? "LOW";
  const verdict: Verdict = level === "HIGH" ? "BEST" : level === "MEDIUM" ? "GOOD" : "WEAK";
  if (!opp.grade) return { verdict, why: "Overall model confidence" };
  const strong = opp.grade.factors.filter((f) => f.level === "HIGH").map((f) => f.name.toLowerCase());
  const weak = opp.grade.factors.filter((f) => f.level === "LOW").map((f) => f.name.toLowerCase());
  const why = [strong.length ? `Strong: ${strong.join(", ")}` : "", weak.length ? `Weak: ${weak.join(", ")}` : ""].filter(Boolean).join(" · ");
  return { verdict, why: why || opp.grade.summary };
}

const LEANS: Partial<Record<StrategyType, Lean>> = {
  LONG_CALL: "BULLISH", BULL_CALL_SPREAD: "BULLISH", BULL_PUT_SPREAD: "BULLISH", CALL_BACKSPREAD: "BULLISH", CALL_RATIO_SPREAD: "BULLISH",
  LONG_PUT: "BEARISH", BEAR_PUT_SPREAD: "BEARISH", BEAR_CALL_SPREAD: "BEARISH", PUT_BACKSPREAD: "BEARISH", PUT_RATIO_SPREAD: "BEARISH",
  LONG_STRADDLE: "BIG_MOVE", LONG_STRANGLE: "BIG_MOVE",
  COVERED_CALL: "HEDGE", PROTECTIVE_PUT: "HEDGE", COLLAR: "HEDGE",
};
/** The market view a strategy pays on - the same map as the backend's strategyBias. */
export const leanOf = (strategy: StrategyType): Lean => LEANS[strategy] ?? "RANGE";

export const inr = (value: number | null, unlimited = "Unlimited") =>
  value === null ? unlimited : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

/** "Sell 820 CE · Buy 840 CE". */
export function legsText(opp: Pick<RankedOpportunityDto, "legs">): string {
  return opp.legs.map((leg) => `${leg.action === "SELL" ? "Sell" : "Buy"} ${leg.optionType === "EQ" ? "shares" : `${leg.strike} ${leg.optionType}`}`).join(" · ");
}

/** Per lot: "You receive ₹3,218" for a credit, "You pay ₹4,875" for a debit. */
export function premiumText(netPremium: number): string {
  return netPremium >= 0 ? `You receive ${inr(netPremium)}` : `You pay ${inr(-netPremium)}`;
}

/**
 * A maximum profit that is the stock running away (or to zero) - a bought call or put, or anything over 10x its
 * risk: a theoretical bound, shown as open-ended, with no reward ratio built on it.
 */
export function theoreticalMax(opp: Pick<RankedOpportunityDto, "maxLoss" | "maxProfit">): boolean {
  return opp.maxProfit === null || (opp.maxLoss !== null && opp.maxLoss > 0 && opp.maxProfit > 10 * opp.maxLoss);
}

/** Reward per ₹1 of risk, as "1 : 0.27" - none for a theoretical maximum. */
export function rewardRatio(opp: Pick<RankedOpportunityDto, "maxLoss" | "maxProfit">): string | null {
  if (opp.maxLoss === null || opp.maxProfit === null || !(opp.maxLoss > 0) || theoreticalMax(opp)) return null;
  return `1 : ${(opp.maxProfit / opp.maxLoss).toFixed(2)}`;
}

/** Calendar days to expiry in IST - 0 on expiry day. */
export function daysLeft(expiry: string | undefined, now = Date.now()): number | null {
  if (!expiry) return null;
  const expiryDay = Date.parse(`${expiry.slice(0, 10)}T00:00:00.000Z`);
  const today = Date.parse(`${new Date(now + 330 * 60_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
  return Number.isFinite(expiryDay) ? Math.max(0, Math.round((expiryDay - today) / 86_400_000)) : null;
}

export const daysLeftText = (days: number) => (days === 0 ? "expires today" : `${days} day${days === 1 ? "" : "s"} left`);

export const istTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
export const istDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });

/** "18 min", "2 h 5 min", "3 d". */
export function durationText(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  return `${Math.round(minutes / (24 * 60))} d`;
}

/** "Live since 10:42 (18 min)", plus how long it has held its status when that started later. */
export function timingOf(opp: Pick<RankedOpportunityDto, "signalSince" | "statusSince" | "status" | "validUntil">, now = Date.now()) {
  const since = opp.signalSince ?? null;
  const statusSince = opp.statusSince && opp.statusSince !== opp.signalSince ? opp.statusSince : null;
  return {
    since: since ? `Live since ${istTime(since)} (${durationText(now - Date.parse(since))})` : null,
    status: statusSince ? `${opp.status.charAt(0)}${opp.status.slice(1).toLowerCase()} for ${durationText(now - Date.parse(statusSince))}` : null,
    validUntil: opp.validUntil ? `Valid till ${istTime(opp.validUntil)}` : null,
    /** New in the last 15 minutes - worth a look before it moves. */
    fresh: since !== null && now - Date.parse(since) < 15 * 60_000,
  };
}

/**
 * One line on how a setup fits the buy/sell signal on your own trader-type candles, e.g.
 * "Matches your 5m Supertrend (BUY)". Null when the radar wasn't personalized (no trader type).
 */
export function timeframeFitText(signal: RankedOpportunityDto["timeframeSignal"]): { text: string; tone: "good" | "bad" | "muted"; title: string } | null {
  if (!signal) return null;
  const yours = `your ${signal.intervalLabel} ${signal.strategyLabel}`;
  const since = signal.since ? ` since ${signal.interval === "day" || signal.interval === "week" ? istDate(signal.since) : istTime(signal.since)}` : "";
  const formingNote = signal.forming ? `\nThe ${signal.intervalLabel} bar still forming says ${signal.forming} - it only counts once that bar closes.` : "";
  const title = `${signal.reason ? `${signal.strategyLabel} on closed ${signal.intervalLabel} candles: ${signal.reason}${since}` : `${signal.strategyLabel} on closed ${signal.intervalLabel} candles`}${formingNote}`;
  const forming = signal.forming ? ` · ${signal.forming} forming` : "";
  if (signal.lagging) return { text: `${yours[0].toUpperCase()}${yours.slice(1)} candles are behind - signal not used`, tone: "muted", title };
  if (!signal.side) return { text: `No ${signal.intervalLabel} ${signal.strategyLabel} signal yet${forming}`, tone: "muted", title };
  switch (signal.fit) {
    case "AGREES":
      return { text: `Matches ${yours} (${signal.side})${forming}`, tone: "good", title };
    case "AGAINST":
      return { text: `Against ${yours} (${signal.side}) - held at Watch${forming}`, tone: "bad", title };
    default:
      return { text: `${yours[0].toUpperCase()}${yours.slice(1)}: ${signal.side} - no direction to match${forming}`, tone: "muted", title };
  }
}

/**
 * "Your 5m Supertrend: matching avg +₹1,200 (14) · against avg -₹800 (9)" - whether holding setups against your
 * timeframe signal has paid, from settled paper results. Null without a signal or any settled result.
 */
export function timeframeRecordText(record: TrackRecordDto | undefined, signal: RankedOpportunityDto["timeframeSignal"]): string | null {
  const row = signal && record?.byTimeframe?.find((item) => item.key === `${signal.interval}:${signal.strategy}`);
  if (!row || row.agrees.settled + row.against.settled === 0) return null;
  const side = (name: string, stats: typeof row.agrees) => `${name} ${stats.avgPnl === null ? "—" : `avg ${stats.avgPnl >= 0 ? "+" : "-"}${inr(Math.abs(stats.avgPnl))}`} (${stats.settled})`;
  return `Your ${row.label}: ${side("matching", row.agrees)} · ${side("against", row.against)}`;
}

/**
 * "Your Swing Trader timeframes: BUY avg +₹1,200 (14) · WATCH avg +₹300 (9) · AVOID avg -₹800 (6)" - how settled
 * paper setups did by what your profile said when they appeared. Null without a settled one.
 */
export function profileRecordText(record: TrackRecordDto | undefined, traderType: TraderType | undefined): string | null {
  const row = traderType && record?.byProfile?.find((item) => item.traderType === traderType);
  if (!row || row.buy.settled + row.watch.settled + row.avoid.settled === 0) return null;
  const part = (name: string, stats: typeof row.buy) => `${name} ${stats.avgPnl === null ? "—" : `avg ${stats.avgPnl >= 0 ? "+" : "-"}${inr(Math.abs(stats.avgPnl))}`} (${stats.settled})`;
  return `Your ${row.label} timeframes: ${part("BUY", row.buy)} · ${part("WATCH", row.watch)} · ${part("AVOID", row.avoid)}`;
}

/** A setup your timeframes say to avoid for your horizon (the legacy entry-signal fit on an older server). */
export const againstYourTimeframes = (opp: Pick<RankedOpportunityDto, "timeframeSignal" | "multiTimeframe">) =>
  opp.multiTimeframe?.decision ? opp.multiTimeframe.decision.verdict === "AVOID" : opp.timeframeSignal?.fit === "AGAINST";

/** Setups your timeframes call BUY first, WATCH next, AVOID last. */
export const timeframeFitRank = (opp: Pick<RankedOpportunityDto, "timeframeSignal" | "multiTimeframe">) => {
  const verdict = opp.multiTimeframe?.decision?.verdict;
  if (verdict) return verdict === "BUY" ? 0 : verdict === "AVOID" ? 2 : 1;
  return opp.timeframeSignal?.fit === "AGREES" ? 0 : opp.timeframeSignal?.fit === "AGAINST" ? 2 : 1;
};

/** "after costs, closing after 7 days" - which hold an expected edge is measured over (to expiry when none is said). */
export const edgeHoldText = (edge: Pick<NonNullable<RankedOpportunityDto["expectedEdge"]>, "horizon">) =>
  edge.horizon ? `if closed ${edge.horizon.replace(/^Next /, "after ").toLowerCase()}` : "held to expiry";

// --- filters and sorting -----------------------------------------------------

export type SortKey = "BEST" | "EXPECTED_PROFIT" | "CHANCE" | "REWARD_RISK" | "NEWEST";
export const SORT_LABEL: Record<SortKey, string> = { BEST: "Best first", EXPECTED_PROFIT: "Expected profit", CHANCE: "Chance of profit", REWARD_RISK: "Reward per risk", NEWEST: "Newest signal" };

export interface RadarFilters {
  minVerdict: Verdict;
  lean: Lean | "ALL";
  /** ₹ per lot; null = any. */
  maxLoss: number | null;
  /** %; null = any. */
  minChance: number | null;
  /** Days to expiry; null = any. */
  maxDays: number | null;
  readyOnly: boolean;
  /** Hide setups that repeat a higher-ranked idea's thesis (same direction, same market factor). */
  hideRepeats: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: RadarFilters = { minVerdict: "WEAK", lean: "ALL", maxLoss: null, minChance: null, maxDays: null, readyOnly: false, hideRepeats: false, sort: "BEST" };

export function activeFilterCount(f: RadarFilters): number {
  return [f.minVerdict !== "WEAK", f.lean !== "ALL", f.maxLoss !== null, f.minChance !== null, f.maxDays !== null, f.readyOnly, f.hideRepeats].filter(Boolean).length;
}

export function passesFilters(opp: RankedOpportunityDto, f: RadarFilters, now = Date.now()): boolean {
  if (VERDICT_ORDER.indexOf(verdictOf(opp).verdict) < VERDICT_ORDER.indexOf(f.minVerdict)) return false;
  if (f.lean !== "ALL" && leanOf(opp.strategy) !== f.lean) return false;
  if (f.maxLoss !== null && (opp.maxLoss === null || opp.maxLoss > f.maxLoss)) return false;
  // The chance shown on the row: over your holding period when there is one.
  const chance = chanceOf(opp);
  if (f.minChance !== null && (chance === null || chance < f.minChance)) return false;
  if (f.maxDays !== null) {
    const days = daysLeft(opp.expiry, now);
    if (days === null || days > f.maxDays) return false;
  }
  if (f.readyOnly && opp.status !== "READY") return false;
  if (f.hideRepeats && opp.cluster && !opp.cluster.leader) return false;
  return true;
}

const edgeOf = (opp: RankedOpportunityDto) => opp.expectedEdge?.edgePerRisk ?? -Infinity;
const sameDay = (opp: RankedOpportunityDto) => opp.holdingOutlook?.model === "INTRADAY";
/**
 * The backend's ranking key: expected edge per unit of risk - except between two same-day holds (Scalper, Intraday),
 * whose to-expiry edge says nothing about a trade closed today; those go by the chance of profit over the hold after
 * costs, as the server orders their list (rankForShortHold).
 */
const rankKey = (a: RankedOpportunityDto, b: RankedOpportunityDto) =>
  sameDay(a) && sameDay(b) ? (b.holdingOutlook?.probabilityOfProfit ?? -1) - (a.holdingOutlook?.probabilityOfProfit ?? -1) : edgeOf(b) - edgeOf(a);
const COMPARE: Record<SortKey, (a: RankedOpportunityDto, b: RankedOpportunityDto) => number> = {
  // The verdict first, then fit with your timeframe signal, then the ranking key (rankKey), then model fit.
  BEST: (a, b) => VERDICT_ORDER.indexOf(verdictOf(b).verdict) - VERDICT_ORDER.indexOf(verdictOf(a).verdict) || timeframeFitRank(a) - timeframeFitRank(b) || rankKey(a, b) || b.confidenceScore - a.confidenceScore,
  EXPECTED_PROFIT: (a, b) => (b.expectedEdge?.netEdge ?? -Infinity) - (a.expectedEdge?.netEdge ?? -Infinity),
  CHANCE: (a, b) => (chanceOf(b) ?? -1) - (chanceOf(a) ?? -1),
  REWARD_RISK: (a, b) => (b.maxLoss && b.maxProfit !== null ? b.maxProfit / b.maxLoss : -1) - (a.maxLoss && a.maxProfit !== null ? a.maxProfit / a.maxLoss : -1),
  // A row without a start time has an unknown age - it sorts after every dated one.
  NEWEST: (a, b) => (b.signalSince ? Date.parse(b.signalSince) : -Infinity) - (a.signalSince ? Date.parse(a.signalSince) : -Infinity) || 0,
};
export const sortOpportunities = (rows: RankedOpportunityDto[], sort: SortKey) => [...rows].sort((a, b) => COMPARE[sort](a, b) || COMPARE.BEST(a, b));
