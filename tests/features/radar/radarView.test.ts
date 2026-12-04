import { describe, expect, it } from "vitest";
import type { OpportunityGradeDto, RankedOpportunityDto } from "../../../src/api/types";
import { DEFAULT_FILTERS, edgeHoldText, activeFilterCount, daysLeft, daysLeftText, durationText, legsText, passesFilters, premiumText, rewardRatio, sortOpportunities, timeframeFitText, timeframeRecordText, timingOf, verdictOf } from "../../../src/features/radar/radarView";

const NOW = Date.parse("2026-10-14T08:00:00.000Z"); // 13:30 IST

function grade(level: "HIGH" | "MEDIUM" | "LOW", factors: Array<[string, "HIGH" | "MEDIUM" | "LOW"]>): OpportunityGradeDto {
  return { level, points: 0, cap: null, summary: `${level} summary`, factors: factors.map(([name, l], i) => ({ key: `f${i}` as never, name, level: l, detail: `${name} detail` })) };
}
const WEAK_GRADE = grade("LOW", [["Market direction", "MEDIUM"], ["Risk / reward", "LOW"], ["Model confidence", "MEDIUM"], ["Liquidity", "HIGH"], ["Expected profit", "LOW"]]);
const BEST_GRADE = grade("HIGH", [["Market direction", "HIGH"], ["Risk / reward", "HIGH"], ["Model confidence", "HIGH"], ["Liquidity", "HIGH"], ["Expected profit", "MEDIUM"]]);

function opp(o: Partial<RankedOpportunityDto> = {}): RankedOpportunityDto {
  return {
    rank: 1, underlyingSymbol: "SBIN", strategy: "BEAR_CALL_SPREAD", strategyLabel: "Bear Call Spread", status: "READY", confidenceScore: 93.47, riskClass: "CONSERVATIVE", spotPrice: 812,
    netPremium: 3218, maxLoss: 11783, maxProfit: 3218, riskRewardRatio: 0.27, breakevens: [831.5], netGreeks: null, probabilityOfProfit: 72, reason: "", expiry: "2026-10-27",
    legs: [{ action: "SELL", optionType: "CE", strike: 820 }, { action: "BUY", optionType: "CE", strike: 840 }] as never,
    marketEvidence: { regimeCondition: "TRENDING", regimeSentiment: "BEARISH", indiaVix: 13, putCallRatio: 1, averageIv: 0.2, eventRisk: null },
    scoreBreakdown: {} as never, lastRecalculated: new Date(NOW).toISOString(), grade: WEAK_GRADE,
    expectedEdge: { expectedValue: 0, costs: 80, netEdge: 566, risk: 11783, edgePerRisk: 0.048, forecastVol: 0.2 },
    ...o,
  } as RankedOpportunityDto;
}

describe("verdict - the plain-words call, independent of model fit", () => {
  it("V-01 the screenshot case: model fit 93.47 with weak risk/reward and expected profit reads Weak, with why", () => {
    expect(verdictOf(opp())).toEqual({ verdict: "WEAK", why: "Strong: liquidity · Weak: risk / reward, expected profit" });
  });
  it("V-02 a HIGH grade is Best, MEDIUM is Good; without a grade the overall model confidence decides", () => {
    expect(verdictOf(opp({ grade: BEST_GRADE, confidenceScore: 60 })).verdict).toBe("BEST");
    expect(verdictOf(opp({ grade: grade("MEDIUM", []) })).verdict).toBe("GOOD");
    expect(verdictOf(opp({ grade: undefined, confidenceLevels: { direction: "HIGH", volatility: "HIGH", execution: "HIGH", overall: "HIGH" } }))).toEqual({ verdict: "BEST", why: "Overall model confidence" });
    expect(verdictOf(opp({ grade: undefined, confidenceLevels: undefined })).verdict).toBe("WEAK");
  });
});

describe("trade, money and timing text", () => {
  it("T-01 legs, what you receive or pay per lot, and reward per ₹1 of risk", () => {
    expect(legsText(opp())).toBe("Sell 820 CE · Buy 840 CE");
    expect(premiumText(3218)).toBe("You receive ₹3,218");
    expect(premiumText(-4875)).toBe("You pay ₹4,875");
    expect(rewardRatio(opp())).toBe("1 : 0.27");
    expect(rewardRatio(opp({ maxLoss: null }))).toBeNull();
  });
  it("T-02 days to expiry and durations", () => {
    expect(daysLeft("2026-10-27", NOW)).toBe(13);
    expect(daysLeft("2026-10-14", NOW)).toBe(0);
    expect(daysLeftText(0)).toBe("expires today");
    expect(daysLeftText(1)).toBe("1 day left");
    expect(durationText(18 * 60_000)).toBe("18 min");
    expect(durationText(125 * 60_000)).toBe("2 h 5 min");
    expect(durationText(3 * 86_400_000)).toBe("3 d");
  });
  it("T-03 timing: live since (IST), how long in its status when that started later, valid till, and new in the last 15 min", () => {
    const t = timingOf(opp({ signalSince: new Date(NOW - 42 * 60_000).toISOString(), statusSince: new Date(NOW - 12 * 60_000).toISOString(), validUntil: new Date(NOW + 5 * 60_000).toISOString() }), NOW);
    expect(t).toEqual({ since: "Live since 12:48 (42 min)", status: "Ready for 12 min", validUntil: "Valid till 13:35", fresh: false });
    expect(timingOf(opp({ signalSince: new Date(NOW - 5 * 60_000).toISOString(), statusSince: new Date(NOW - 5 * 60_000).toISOString() }), NOW)).toMatchObject({ status: null, fresh: true });
    expect(timingOf(opp(), NOW)).toMatchObject({ since: null, fresh: false });
  });
});

describe("filters and sorting", () => {
  const f = (o: Partial<typeof DEFAULT_FILTERS>) => ({ ...DEFAULT_FILTERS, ...o });
  it("F-01 each filter keeps only what it says", () => {
    expect(passesFilters(opp(), f({ minVerdict: "GOOD" }), NOW)).toBe(false);
    expect(passesFilters(opp({ grade: BEST_GRADE }), f({ minVerdict: "BEST" }), NOW)).toBe(true);
    expect(passesFilters(opp(), f({ lean: "BEARISH" }), NOW)).toBe(true);
    expect(passesFilters(opp(), f({ lean: "BULLISH" }), NOW)).toBe(false);
    expect(passesFilters(opp(), f({ maxLoss: 10_000 }), NOW)).toBe(false);
    expect(passesFilters(opp({ maxLoss: null }), f({ maxLoss: 50_000 }), NOW)).toBe(false);
    expect(passesFilters(opp(), f({ minChance: 70 }), NOW)).toBe(true);
    expect(passesFilters(opp({ probabilityOfProfit: null }), f({ minChance: 50 }), NOW)).toBe(false);
    expect(passesFilters(opp(), f({ maxDays: 7 }), NOW)).toBe(false);
    expect(passesFilters(opp({ status: "WATCH" }), f({ readyOnly: true }), NOW)).toBe(false);
    expect(passesFilters(opp({ cluster: { key: "k", size: 3, leader: false } }), f({ hideRepeats: true }), NOW)).toBe(false);
    expect(activeFilterCount(f({ readyOnly: true, maxLoss: 10_000 }))).toBe(2);
  });
  it("F-02 sorting: best first puts the verdict ahead of model fit; the other keys sort on what they name", () => {
    const weakHighFit = opp({ underlyingSymbol: "SBIN", confidenceScore: 100 });
    const best = opp({ underlyingSymbol: "INFY", grade: BEST_GRADE, confidenceScore: 70, probabilityOfProfit: 55, maxProfit: 9000, maxLoss: 5000, expectedEdge: { expectedValue: 0, costs: 0, netEdge: 1200, risk: 5000, edgePerRisk: 0.24, forecastVol: 0 }, signalSince: new Date(NOW - 60_000).toISOString() });
    const symbols = (key: Parameters<typeof sortOpportunities>[1]) => sortOpportunities([weakHighFit, best], key).map((o) => o.underlyingSymbol);
    expect(symbols("BEST")).toEqual(["INFY", "SBIN"]);
    expect(symbols("EXPECTED_PROFIT")).toEqual(["INFY", "SBIN"]);
    expect(symbols("CHANCE")).toEqual(["SBIN", "INFY"]);
    expect(symbols("REWARD_RISK")).toEqual(["INFY", "SBIN"]);
    expect(symbols("NEWEST")).toEqual(["INFY", "SBIN"]);
  });
});

describe("your timeframe signal", () => {
  const signal = (fit: "AGREES" | "AGAINST" | "NEUTRAL" | "UNKNOWN", o: Partial<NonNullable<RankedOpportunityDto["timeframeSignal"]>> = {}) =>
    ({ interval: "5minute", intervalLabel: "5m", strategy: "supertrend", strategyLabel: "Supertrend", side: "SELL", since: "2026-10-14T05:12:00.000Z", price: 810, barsAgo: 3, reason: "price closed below the Supertrend line", forming: null, lagging: false, fit, ...o }) as NonNullable<RankedOpportunityDto["timeframeSignal"]>;

  it("TF-01 says how the setup fits, in plain words", () => {
    expect(timeframeFitText(undefined)).toBeNull();
    expect(timeframeFitText(signal("AGREES"))).toMatchObject({ text: "Matches your 5m Supertrend (SELL)", tone: "good" });
    expect(timeframeFitText(signal("AGAINST", { side: "BUY" }))).toMatchObject({ text: "Against your 5m Supertrend (BUY) - held at Watch", tone: "bad" });
    expect(timeframeFitText(signal("NEUTRAL"))?.text).toBe("Your 5m Supertrend: SELL - no direction to match");
    expect(timeframeFitText(signal("UNKNOWN", { side: null }))?.text).toBe("No 5m Supertrend signal yet");
    expect(timeframeFitText(signal("UNKNOWN", { lagging: true }))?.text).toBe("Your 5m Supertrend candles are behind - signal not used");
    expect(timeframeFitText(signal("AGREES"))?.title).toContain("since 10:42");
  });

  it("TF-03 a flip on the bar still forming is shown, not acted on", () => {
    const text = timeframeFitText(signal("AGREES", { forming: "BUY" }));
    expect(text?.text).toBe("Matches your 5m Supertrend (SELL) · BUY forming");
    expect(text?.title).toContain("still forming says BUY - it only counts once that bar closes");
  });

  it("TF-04 the track record for your own timeframe: matching vs against", () => {
    const stats = (settled: number, avgPnl: number | null) => ({ settled, avgPnl, totalPnl: (avgPnl ?? 0) * settled, winRatePercent: null });
    const record = { byTimeframe: [{ key: "5minute:supertrend", label: "5m Supertrend", traderTypes: ["Intraday Trader"], agrees: stats(14, 1200), against: stats(9, -800) }] } as never;
    expect(timeframeRecordText(record, signal("AGREES"))).toBe("Your 5m Supertrend: matching avg +₹1,200 (14) · against avg -₹800 (9)");
    expect(timeframeRecordText(record, signal("AGREES", { interval: "1hour", strategy: "macd" }))).toBeNull();
    expect(timeframeRecordText(record, undefined)).toBeNull();
    expect(timeframeRecordText({ byTimeframe: [{ key: "5minute:supertrend", label: "5m Supertrend", traderTypes: [], agrees: stats(0, null), against: stats(0, null) }] } as never, signal("AGREES"))).toBeNull();
  });

  it("TF-02 Best first: within a verdict, setups matching your signal come before those against it", () => {
    const against = opp({ underlyingSymbol: "A", grade: BEST_GRADE, timeframeSignal: signal("AGAINST"), expectedEdge: { ...opp().expectedEdge!, edgePerRisk: 0.3 } });
    const none = opp({ underlyingSymbol: "B", grade: BEST_GRADE, expectedEdge: { ...opp().expectedEdge!, edgePerRisk: 0.2 } });
    const agrees = opp({ underlyingSymbol: "C", grade: BEST_GRADE, timeframeSignal: signal("AGREES"), expectedEdge: { ...opp().expectedEdge!, edgePerRisk: 0.1 } });
    const weakAgrees = opp({ underlyingSymbol: "D", timeframeSignal: signal("AGREES") });
    expect(sortOpportunities([against, weakAgrees, none, agrees], "BEST").map((o) => o.underlyingSymbol)).toEqual(["C", "B", "A", "D"]);
  });
});

describe("which hold the expected edge is measured over", () => {
  it("says so when it's closed before expiry, and to expiry otherwise", () => {
    expect(edgeHoldText({ horizon: "Next 7 days" })).toBe("if closed after 7 days");
    expect(edgeHoldText({ horizon: null })).toBe("held to expiry");
    expect(edgeHoldText({})).toBe("held to expiry");
  });
});

describe("same-day holds rank by their odds over the hold", () => {
  const intraday = (symbol: string, chance: number, edgePerRisk: number) =>
    opp({ underlyingSymbol: symbol, grade: BEST_GRADE, expectedEdge: { ...opp().expectedEdge!, edgePerRisk }, holdingOutlook: { model: "INTRADAY", label: "Next 10 min", probabilityOfProfit: chance } as never });

  it("Best first: between same-day holds, the better chance over the hold wins - not the to-expiry edge", () => {
    expect(sortOpportunities([intraday("A", 40, 0.3), intraday("B", 55, 0.05)], "BEST").map((o) => o.underlyingSymbol)).toEqual(["B", "A"]);
  });

  it("everyone else still goes by the expected edge", () => {
    const swing = (symbol: string, edgePerRisk: number) => opp({ underlyingSymbol: symbol, grade: BEST_GRADE, expectedEdge: { ...opp().expectedEdge!, edgePerRisk }, holdingOutlook: { model: "SWING", label: "Next 7 days", probabilityOfProfit: 90 } as never });
    expect(sortOpportunities([swing("A", 0.05), swing("B", 0.3)], "BEST").map((o) => o.underlyingSymbol)).toEqual(["B", "A"]);
  });
});
