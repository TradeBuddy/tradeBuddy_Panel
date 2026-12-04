import { describe, expect, it } from "vitest";
import type { OpportunityGradeDto, RankedOpportunityDto } from "../../../src/api/types";
import {
  DEFAULT_SORT, EMPTY_FILTERS, activeChips, columnActive, exitTypeOf, parseFilters, passesColumnFilters, resetColumn, rewardOf, signalOf, sortRows,
  type ColumnFilters, type RadarRow,
} from "../../../src/features/radar/columnFilters";

const grade = (level: "HIGH" | "MEDIUM" | "LOW"): OpportunityGradeDto => ({ level, points: 0, cap: null, summary: level, factors: [] });
function opp(o: Partial<RankedOpportunityDto> = {}): RankedOpportunityDto {
  return {
    rank: 1, underlyingSymbol: "SBIN", strategy: "BEAR_CALL_SPREAD", strategyLabel: "Bear Call Spread", status: "READY", recommendationState: "QUALIFIED", confidenceScore: 80, riskClass: "CONSERVATIVE", spotPrice: 812,
    netPremium: 3218, maxLoss: 11783, maxProfit: 3218, riskRewardRatio: 0.27, breakevens: [831.5], netGreeks: null, probabilityOfProfit: 72, reason: "", expiry: "2026-11-24",
    legs: [] as never, marketEvidence: {} as never, scoreBreakdown: {} as never, lastRecalculated: "2026-11-19T05:00:00.000Z", grade: grade("LOW"),
    expectedEdge: { expectedValue: 0, costs: 80, netEdge: 566, risk: 11783, edgePerRisk: 0.048, forecastVol: 0.2 },
    exitPlan: { timeStopAt: null, timeStopHard: false } as never,
    ...o,
  } as RankedOpportunityDto;
}
const setup = (o: Partial<RankedOpportunityDto> = {}): RadarRow => {
  const value = opp(o);
  return { kind: "setup", symbol: value.underlyingSymbol, opp: value };
};
const none = (symbol: string): RadarRow => ({ kind: "none", symbol, row: { symbol, reason: "no edge", codes: [], market: null } });
const symbols = (rows: RadarRow[]) => rows.map((row) => row.symbol);

const sbin = setup();
const infy = setup({ underlyingSymbol: "INFY", strategy: "BULL_CALL_SPREAD", grade: grade("HIGH"), maxLoss: 4000, maxProfit: 6000, probabilityOfProfit: 52, expectedEdge: { expectedValue: 0, costs: 0, netEdge: 900, risk: 4000, edgePerRisk: 0.22, forecastVol: 0.2 }, status: "WATCH", recommendationState: "WATCH" });
const tcs = setup({ underlyingSymbol: "TCS", strategy: "LONG_CALL", grade: grade("MEDIUM"), maxLoss: 9000, maxProfit: null, probabilityOfProfit: null, expectedEdge: null, exitPlan: { timeStopAt: "2026-11-19T09:45:00.000Z", timeStopHard: true } as never });
const wipro = none("WIPRO");
const rows = [sbin, infy, tcs, wipro];
const only = (patch: Partial<ColumnFilters>) => symbols(rows.filter((row) => passesColumnFilters(row, { ...EMPTY_FILTERS, ...patch })));

describe("column filters", () => {
  it("each column filters on its own value", () => {
    expect(only({ stocks: ["TCS", "WIPRO"] })).toEqual(["TCS", "WIPRO"]);
    expect(only({ strategies: ["NO_STRATEGY"] })).toEqual(["WIPRO"]);
    expect(only({ verdicts: ["BEST", "NO_TRADE"] })).toEqual(["INFY", "WIPRO"]);
    expect(only({ signals: ["READY"] })).toEqual(["SBIN", "TCS"]);
    expect(only({ statuses: ["WATCH"] })).toEqual(["INFY"]);
    expect(only({ exitTypes: ["CLOSE_BY_TIME"] })).toEqual(["TCS"]);
    expect(only({ expiries: ["2026-11-24"] })).toEqual(["SBIN", "INFY", "TCS"]);
    expect(only({ lean: "BULLISH" })).toEqual(["INFY", "TCS"]);
  });

  it("filters combine - a row must match every one", () => {
    expect(only({ verdicts: ["BEST", "WEAK"], maxLoss: { min: null, max: 10_000 } })).toEqual(["INFY"]);
    expect(only({ stocks: ["SBIN", "INFY"], chance: { min: 70, max: null } })).toEqual(["SBIN"]);
  });

  it("a missing value never counts as zero - the row is left out while that range is set", () => {
    // TCS has no chance, no expected profit and an open-ended maximum (no ratio); WIPRO has no setup at all.
    expect(only({ chance: { min: 0, max: null } })).toEqual(["SBIN", "INFY"]);
    expect(only({ profit: { min: null, max: 1000 } })).toEqual(["SBIN", "INFY"]);
    expect(rewardOf(tcs)).toBeNull();
    expect(only({ reward: { min: 0.1, max: null } })).toEqual(["SBIN", "INFY"]);
  });

  it("Ready only once the radar confirmed it; no-setup rows are No trade", () => {
    expect(signalOf(setup({ status: "READY", recommendationState: "WAIT_CONFIRMATION" }))).toBe("WATCH");
    expect(signalOf(wipro)).toBe("NO_TRADE");
    expect(exitTypeOf(setup({ exitPlan: undefined }))).toBeNull();
  });

  it("chips name each active value; removing one leaves the rest; a column resets alone", () => {
    const filters: ColumnFilters = { ...EMPTY_FILTERS, verdicts: ["BEST"], strategies: ["LONG_CALL"], chance: { min: 70, max: null }, profit: { min: 2000, max: null }, lean: "BEARISH" };
    const chips = activeChips(filters);
    expect(chips.map((chip) => chip.text)).toEqual(["Long Call", "Best", "Expected ₹2,000+", "Chance 70%+", "Bearish view"]);
    const withoutBest = chips.find((chip) => chip.text === "Best")!.remove(filters);
    expect(withoutBest).toMatchObject({ verdicts: [], strategies: ["LONG_CALL"], lean: "BEARISH" });
    expect(resetColumn(filters, "strategy")).toMatchObject({ strategies: [], lean: "ALL", verdicts: ["BEST"] });
    expect(columnActive(filters, "chance")).toBe(true);
    expect(columnActive(filters, "expiry")).toBe(false);
  });
});

describe("sorting", () => {
  it("Best first is the radar's own ranking, stocks without a setup last", () => {
    expect(symbols(sortRows([wipro, sbin, tcs, infy], DEFAULT_SORT))).toEqual(["INFY", "TCS", "SBIN", "WIPRO"]);
  });

  it("a column sorts by its value either way, with missing values last both times", () => {
    expect(symbols(sortRows(rows, { column: "chance", dir: "desc" }))).toEqual(["SBIN", "INFY", "TCS", "WIPRO"]);
    expect(symbols(sortRows(rows, { column: "chance", dir: "asc" }))).toEqual(["INFY", "SBIN", "TCS", "WIPRO"]);
    expect(symbols(sortRows(rows, { column: "stock", dir: "asc" }))).toEqual(["INFY", "SBIN", "TCS", "WIPRO"]);
    expect(symbols(sortRows(rows, { column: "maxLoss", dir: "asc" }))).toEqual(["INFY", "TCS", "SBIN", "WIPRO"]);
  });
});

describe("saved filters", () => {
  it("read back defensively: unknown values dropped, ranges kept only as numbers", () => {
    const saved = parseFilters(JSON.stringify({ verdicts: ["BEST", "AMAZING"], signals: ["READY"], chance: { min: "70", max: 90 }, expiries: ["2026-11-24", "soon"], lean: "SIDEWAYS", hideRepeats: true }));
    expect(saved).toMatchObject({ verdicts: ["BEST"], signals: ["READY"], chance: { min: null, max: 90 }, expiries: ["2026-11-24"], lean: "ALL", hideRepeats: true });
    expect(parseFilters("{broken")).toEqual(EMPTY_FILTERS);
    expect(parseFilters(null)).toEqual(EMPTY_FILTERS);
  });
});
