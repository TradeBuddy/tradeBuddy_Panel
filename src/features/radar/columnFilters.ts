import type { RankedOpportunityDto } from "../../api/types";
import { chanceOf } from "../../utils/holdingOutlook";
import { LEAN_LABEL, VERDICT_LABEL, daysLeft, istDate, leanOf, sortOpportunities, theoreticalMax, verdictOf, type Lean } from "./radarView";

/**
 * The Radar table's column filters and sorting - pure, so the page and its tests share them. Every row is a stock:
 * its setup, or (no setup) the reason. A value the backend didn't send is missing, never zero: a row without it is
 * left out while that column's filter is on, and sorts last either way.
 */

export interface NoSetupRow {
  symbol: string;
  reason: string;
  codes: string[];
  /** Market state the radar read for it (e.g. SIDEWAYS_LOW_VOL), when it was evaluated. */
  market: string | null;
}

export type RadarRow = { kind: "setup"; symbol: string; opp: RankedOpportunityDto } | { kind: "none"; symbol: string; row: NoSetupRow };

export type VerdictValue = "BEST" | "GOOD" | "WEAK" | "NO_TRADE";
export type SignalValue = "READY" | "WATCH" | "NO_TRADE";
export type ExitType = "CLOSE_BY_TIME" | "EXIT_BY_DATE" | "TARGET_OR_LIMIT";
export const NO_STRATEGY = "NO_STRATEGY";

export const VERDICT_FILTER_LABEL: Record<VerdictValue, string> = { BEST: VERDICT_LABEL.BEST, GOOD: VERDICT_LABEL.GOOD, WEAK: VERDICT_LABEL.WEAK, NO_TRADE: "No trade" };
export const SIGNAL_LABEL: Record<SignalValue, string> = { READY: "Ready", WATCH: "Watch / waiting", NO_TRADE: "No trade" };
export const EXIT_TYPE_LABEL: Record<ExitType, string> = { CLOSE_BY_TIME: "Close by a set time", EXIT_BY_DATE: "Exit by a date", TARGET_OR_LIMIT: "Target / risk limit only" };

export interface Range {
  min: number | null;
  max: number | null;
}

export interface ColumnFilters {
  stocks: string[];
  strategies: string[];
  verdicts: VerdictValue[];
  signals: SignalValue[];
  statuses: string[];
  exitTypes: ExitType[];
  /** Expiry dates, yyyy-mm-dd. */
  expiries: string[];
  /** Reward per ₹1 of risk. */
  reward: Range;
  /** ₹ per lot. */
  maxLoss: Range;
  /** Model expected profit after costs, ₹ per lot. */
  profit: Range;
  /** %. */
  chance: Range;
  lean: Lean | "ALL";
  /** Hide setups that repeat a higher-ranked idea's thesis. */
  hideRepeats: boolean;
}

const ANY: Range = { min: null, max: null };
export const EMPTY_FILTERS: ColumnFilters = {
  stocks: [], strategies: [], verdicts: [], signals: [], statuses: [], exitTypes: [], expiries: [],
  reward: ANY, maxLoss: ANY, profit: ANY, chance: ANY, lean: "ALL", hideRepeats: false,
};

export type ColumnKey = "stock" | "strategy" | "verdict" | "reward" | "maxLoss" | "profit" | "chance" | "expiry" | "exitPlan" | "signal" | "status";

// --- each row's value per column ------------------------------------------------------------------

/** Ready only once the radar has confirmed it (its own lifecycle); every other live state is waiting or watching. */
export function signalOf(row: RadarRow): SignalValue {
  if (row.kind === "none") return "NO_TRADE";
  const { status, recommendationState } = row.opp;
  return status === "READY" && (recommendationState ?? "QUALIFIED") === "QUALIFIED" ? "READY" : "WATCH";
}

export const verdictValueOf = (row: RadarRow): VerdictValue => (row.kind === "none" ? "NO_TRADE" : verdictOf(row.opp).verdict);
export const strategyOf = (row: RadarRow) => (row.kind === "none" ? NO_STRATEGY : row.opp.strategy);
export const statusOf = (row: RadarRow) => (row.kind === "none" ? "NO_TRADE" : row.opp.status);

/** Reward per ₹1 of risk - none for an open-ended (theoretical) maximum or an unlimited loss. */
export function rewardOf(row: RadarRow): number | null {
  if (row.kind === "none") return null;
  const { maxLoss, maxProfit } = row.opp;
  if (maxLoss === null || maxProfit === null || !(maxLoss > 0) || theoreticalMax(row.opp)) return null;
  return maxProfit / maxLoss;
}

export const maxLossOf = (row: RadarRow) => (row.kind === "none" ? null : row.opp.maxLoss);
export const profitOf = (row: RadarRow) => (row.kind === "none" ? null : row.opp.expectedEdge?.netEdge ?? null);
export const chanceValueOf = (row: RadarRow) => (row.kind === "none" ? null : chanceOf(row.opp));
export const expiryOf = (row: RadarRow) => (row.kind === "none" || !row.opp.expiry ? null : row.opp.expiry.slice(0, 10));

export function exitTypeOf(row: RadarRow): ExitType | null {
  if (row.kind === "none" || !row.opp.exitPlan) return null;
  const plan = row.opp.exitPlan;
  return plan.timeStopAt ? (plan.timeStopHard ? "CLOSE_BY_TIME" : "EXIT_BY_DATE") : "TARGET_OR_LIMIT";
}

// --- filtering ---------------------------------------------------------------------------------------

const inRange = (value: number | null, range: Range) => {
  if (range.min === null && range.max === null) return true;
  if (value === null) return false;
  return (range.min === null || value >= range.min) && (range.max === null || value <= range.max);
};
const inList = <T,>(value: T | null, list: T[]) => list.length === 0 || (value !== null && list.includes(value));

/** Every active filter at once - a row shows only when it matches all of them. */
export function passesColumnFilters(row: RadarRow, f: ColumnFilters): boolean {
  if (!inList(row.symbol, f.stocks)) return false;
  if (!inList(strategyOf(row), f.strategies)) return false;
  if (!inList(verdictValueOf(row), f.verdicts)) return false;
  if (!inList(signalOf(row), f.signals)) return false;
  if (!inList(statusOf(row), f.statuses)) return false;
  if (!inList(exitTypeOf(row), f.exitTypes)) return false;
  if (!inList(expiryOf(row), f.expiries)) return false;
  if (!inRange(rewardOf(row), f.reward) || !inRange(maxLossOf(row), f.maxLoss) || !inRange(profitOf(row), f.profit) || !inRange(chanceValueOf(row), f.chance)) return false;
  if (f.lean !== "ALL" && (row.kind === "none" || leanOf(row.opp.strategy) !== f.lean)) return false;
  if (f.hideRepeats && row.kind === "setup" && row.opp.cluster && !row.opp.cluster.leader) return false;
  return true;
}

const rangeActive = (range: Range) => range.min !== null || range.max !== null;

/** Which columns have a filter on - drives the header icon state. */
export function columnActive(f: ColumnFilters, column: ColumnKey): boolean {
  switch (column) {
    case "stock": return f.stocks.length > 0;
    case "strategy": return f.strategies.length > 0 || f.lean !== "ALL";
    case "verdict": return f.verdicts.length > 0;
    case "reward": return rangeActive(f.reward);
    case "maxLoss": return rangeActive(f.maxLoss);
    case "profit": return rangeActive(f.profit);
    case "chance": return rangeActive(f.chance);
    case "expiry": return f.expiries.length > 0;
    case "exitPlan": return f.exitTypes.length > 0;
    case "signal": return f.signals.length > 0;
    case "status": return f.statuses.length > 0;
  }
}

/** One column's filter back to "any". */
export function resetColumn(f: ColumnFilters, column: ColumnKey): ColumnFilters {
  switch (column) {
    case "stock": return { ...f, stocks: [] };
    case "strategy": return { ...f, strategies: [], lean: "ALL" };
    case "verdict": return { ...f, verdicts: [] };
    case "reward": return { ...f, reward: ANY };
    case "maxLoss": return { ...f, maxLoss: ANY };
    case "profit": return { ...f, profit: ANY };
    case "chance": return { ...f, chance: ANY };
    case "expiry": return { ...f, expiries: [] };
    case "exitPlan": return { ...f, exitTypes: [] };
    case "signal": return { ...f, signals: [] };
    case "status": return { ...f, statuses: [] };
  }
}

const label = (value: string) => value.split("_").map((word) => word[0] + word.slice(1).toLowerCase()).join(" ");
const money = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const rangeText = (range: Range, format: (value: number) => string) =>
  range.min !== null && range.max !== null ? `${format(range.min)}–${format(range.max)}` : range.min !== null ? `${format(range.min)}+` : `up to ${format(range.max as number)}`;

/** The removable chips under the table header - one per active value or range. */
export function activeChips(f: ColumnFilters): Array<{ key: string; text: string; remove: (current: ColumnFilters) => ColumnFilters }> {
  const chips: Array<{ key: string; text: string; remove: (current: ColumnFilters) => ColumnFilters }> = [];
  const listChips = <K extends "stocks" | "strategies" | "verdicts" | "signals" | "statuses" | "exitTypes" | "expiries">(field: K, text: (value: ColumnFilters[K][number]) => string) => {
    for (const value of f[field] as string[]) {
      chips.push({ key: `${field}:${value}`, text: text(value as ColumnFilters[K][number]), remove: (current) => ({ ...current, [field]: (current[field] as string[]).filter((item) => item !== value) }) });
    }
  };
  listChips("stocks", (value) => value);
  listChips("strategies", (value) => (value === NO_STRATEGY ? "No suitable strategy" : label(value)));
  listChips("verdicts", (value) => VERDICT_FILTER_LABEL[value]);
  listChips("signals", (value) => `Signal: ${SIGNAL_LABEL[value]}`);
  listChips("statuses", (value) => `Status: ${label(value)}`);
  listChips("exitTypes", (value) => EXIT_TYPE_LABEL[value]);
  listChips("expiries", (value) => `Expiry ${istDate(`${value}T10:00:00.000Z`)}`);
  const range = (field: "reward" | "maxLoss" | "profit" | "chance", name: string, format: (value: number) => string) => {
    if (rangeActive(f[field])) chips.push({ key: field, text: `${name} ${rangeText(f[field], format)}`, remove: (current) => ({ ...current, [field]: ANY }) });
  };
  range("reward", "Reward", (value) => `1:${value}`);
  range("maxLoss", "Max loss", money);
  range("profit", "Expected", money);
  range("chance", "Chance", (value) => `${value}%`);
  if (f.lean !== "ALL") chips.push({ key: "lean", text: `${LEAN_LABEL[f.lean]} view`, remove: (current) => ({ ...current, lean: "ALL" }) });
  if (f.hideRepeats) chips.push({ key: "hideRepeats", text: "Repeats hidden", remove: (current) => ({ ...current, hideRepeats: false }) });
  return chips;
}

// --- sorting -----------------------------------------------------------------------------------------

export type SortColumn = "best" | "stock" | "strategy" | "verdict" | "reward" | "maxLoss" | "profit" | "chance" | "expiry" | "signal";
export interface SortState {
  column: SortColumn;
  dir: "asc" | "desc";
}
export const DEFAULT_SORT: SortState = { column: "best", dir: "desc" };

const VERDICT_RANK: Record<VerdictValue, number> = { BEST: 3, GOOD: 2, WEAK: 1, NO_TRADE: 0 };
const SIGNAL_RANK: Record<SignalValue, number> = { READY: 2, WATCH: 1, NO_TRADE: 0 };

const sortValue = (row: RadarRow, column: SortColumn): number | string | null => {
  switch (column) {
    case "stock": return row.symbol;
    case "strategy": return strategyOf(row);
    case "verdict": return VERDICT_RANK[verdictValueOf(row)];
    case "reward": return rewardOf(row);
    case "maxLoss": return maxLossOf(row);
    case "profit": return profitOf(row);
    case "chance": return chanceValueOf(row);
    case "expiry": return row.kind === "none" ? null : daysLeft(row.opp.expiry);
    case "signal": return SIGNAL_RANK[signalOf(row)];
    case "best": return null;
  }
};

/**
 * Rows in the chosen order. "Best first" is the radar's own ranking (verdict, timeframe fit, expected edge per unit of
 * risk), stocks without a setup after every setup; any other column sorts by its value with missing values last and
 * the radar's ranking breaking ties.
 */
export function sortRows(rows: RadarRow[], sort: SortState): RadarRow[] {
  const setups = rows.filter((row): row is Extract<RadarRow, { kind: "setup" }> => row.kind === "setup");
  const rank = new Map(sortOpportunities(setups.map((row) => row.opp), "BEST").map((opp, index) => [opp, index]));
  const radarOrder = (a: RadarRow, b: RadarRow) =>
    a.kind === "setup" && b.kind === "setup" ? (rank.get(a.opp) ?? 0) - (rank.get(b.opp) ?? 0) : a.kind === b.kind ? a.symbol.localeCompare(b.symbol) : a.kind === "setup" ? -1 : 1;
  if (sort.column === "best") return [...rows].sort(radarOrder);
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const [va, vb] = [sortValue(a, sort.column), sortValue(b, sort.column)];
    if (va === null || vb === null) return va === vb ? radarOrder(a, b) : va === null ? 1 : -1;
    const cmp = typeof va === "string" ? va.localeCompare(vb as string) : va - (vb as number);
    return cmp !== 0 ? cmp * sign : radarOrder(a, b);
  });
}

// --- persistence (this browser) ----------------------------------------------------------------------

const STORAGE_KEY = "radar.columnFilters.v1";

const numberOrNull = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const rangeFrom = (value: unknown): Range => {
  const raw = (value ?? {}) as Partial<Range>;
  return { min: numberOrNull(raw.min), max: numberOrNull(raw.max) };
};
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** Saved filters read back defensively - anything malformed falls back to "any". */
export function parseFilters(raw: string | null): ColumnFilters {
  if (!raw) return EMPTY_FILTERS;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof ColumnFilters, unknown>>;
    const pick = <T extends string>(value: unknown, allowed: readonly T[]) => strings(value).filter((item): item is T => (allowed as readonly string[]).includes(item));
    const lean = typeof data.lean === "string" && (data.lean === "ALL" || data.lean in LEAN_LABEL) ? (data.lean as Lean | "ALL") : "ALL";
    return {
      stocks: strings(data.stocks),
      strategies: strings(data.strategies),
      verdicts: pick(data.verdicts, ["BEST", "GOOD", "WEAK", "NO_TRADE"] as const),
      signals: pick(data.signals, ["READY", "WATCH", "NO_TRADE"] as const),
      statuses: strings(data.statuses),
      exitTypes: pick(data.exitTypes, ["CLOSE_BY_TIME", "EXIT_BY_DATE", "TARGET_OR_LIMIT"] as const),
      expiries: strings(data.expiries).filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)),
      reward: rangeFrom(data.reward),
      maxLoss: rangeFrom(data.maxLoss),
      profit: rangeFrom(data.profit),
      chance: rangeFrom(data.chance),
      lean,
      hideRepeats: data.hideRepeats === true,
    };
  } catch {
    return EMPTY_FILTERS;
  }
}

export function loadFilters(): ColumnFilters {
  try {
    return parseFilters(localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY_FILTERS;
  }
}

export function saveFilters(filters: ColumnFilters): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
  } catch {
    /* Private mode / blocked storage - filters last for this visit only. */
  }
}
