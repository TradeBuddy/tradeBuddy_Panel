import { describe, expect, it } from "vitest";
import type { RankedOpportunityDto, SetupTimeframeDto, TimeframeAnalysisDto, TimeframeDecisionDto, TrackRecordDto } from "../../src/api/types";
import { candleTime, entryText, restrictionText, setupDecisionText, trendText, unusedTimeframeNote } from "../../src/utils/timeframeRecommendation";
import { againstYourTimeframes, profileRecordText, timeframeFitRank } from "../../src/features/radar/radarView";

const decision = (over: Partial<TimeframeDecisionDto> = {}): TimeframeDecisionDto => ({
  want: "UP",
  verdict: "WATCH",
  gate: "ENTRY",
  restriction: "TEMPORARY",
  bias: "BULLISH",
  alignment: "PARTIAL",
  score: 72,
  summary: "Trend fits, entry not confirmed: the 1h MACD is still SELL - waiting for it to turn BUY on a closed bar",
  supporting: [],
  conflicting: [],
  confirmWhen: ["A closed 1h bar with MACD turning BUY"],
  invalidateWhen: ["A closed 4h bar below 22,400 (nearest 4h support)"],
  provisional: false,
  ...over,
});

const setup = (d: TimeframeDecisionDto | null): SetupTimeframeDto => ({
  traderType: "SWING_TRADER",
  horizon: "Days to weeks",
  timeframes: [
    { role: "primary", label: "4h", trend: "UP", strength: "STRONG", status: "OK", lastClosedAt: null },
    { role: "confirmation", label: "1D", trend: "UP", strength: "MODERATE", status: "OK", lastClosedAt: null },
    { role: "entry", label: "1h", trend: "DOWN", strength: "WEAK", status: "STALE", lastClosedAt: null },
  ],
  decision: d,
});

describe("timeframe wording", () => {
  it("a trend reads with its strength; an unusable timeframe says why it wasn't read", () => {
    expect(trendText({ trend: "UP", strength: "STRONG", status: "OK" })).toBe("Up · strong");
    expect(trendText({ trend: "SIDEWAYS", strength: null, status: "OK" })).toBe("Sideways");
    expect(trendText({ trend: null, strength: null, status: "STALE" })).toBe("Not read - candles behind");
    expect(trendText({ trend: null, strength: null, status: "INSUFFICIENT" })).toBe("Not read - not enough history");
  });

  it("the entry line counts closed bars held and marks a forming flip as not yet counting", () => {
    const tf = {
      role: "entry",
      timeframe: "1hour",
      label: "1h",
      trend: "UP",
      strength: "WEAK",
      quality: { status: "OK", usable: true, issues: [], ageMinutes: 0, developing: true },
      signal: { strategy: "macd", strategyLabel: "MACD", side: "SELL", since: null, price: null, heldBars: 3, reason: null, forming: "BUY" },
    } as unknown as TimeframeAnalysisDto;
    expect(entryText(tf)).toBe("MACD SELL · held 3 closed bars · BUY forming (counts once the bar closes)");
    expect(entryText({ ...tf, signal: { ...tf.signal!, side: null, forming: null } })).toBe("No MACD signal yet");
  });

  it("candle times fit the timeframe", () => {
    expect(candleTime("1hour", "2026-10-27T07:45:00.000Z")).toBe("27 Oct 13:15");
    expect(candleTime("day", "2026-10-26T18:30:00.000Z")).toBe("27 Oct");
    expect(candleTime("week", "2026-10-25T18:30:00.000Z")).toBe("wk of 26 Oct");
    expect(candleTime("month", "2026-09-30T18:30:00.000Z")).toBe("Oct 2026");
    expect(candleTime("day", null)).toBe("—");
  });

  it("a timing wait, a bias and a hard stop read differently - AVOID is never a forecast", () => {
    expect(restrictionText(decision())).toMatch(/timing wait - the trend view for your horizon is intact/);
    expect(restrictionText(decision({ verdict: "AVOID", gate: "PRIMARY_TREND", restriction: "BIAS" }))).toMatch(/not a prediction/);
    expect(restrictionText(decision({ verdict: "AVOID", gate: "DATA", restriction: "HARD" }))).toMatch(/nothing is guessed/);
    expect(restrictionText(decision({ verdict: "BUY", gate: null, restriction: null }))).toBeNull();
  });

  it("names the faster timeframes a profile ignores", () => {
    expect(unusedTimeframeNote({ traderLabel: "Long-Term Investor", profile: { entry: "day" } as never })).toBe("4h and faster: not used for a Long-Term Investor's trend or entry - too short for this horizon.");
    expect(unusedTimeframeNote({ traderLabel: "Scalper", profile: { entry: "1minute" } as never })).toBeNull();
  });
});

describe("radar row", () => {
  it("shows the verdict for the setup, with the score called a ranking in the details", () => {
    const line = setupDecisionText(setup(decision()), () => "Swing Trader")!;
    expect(line.text).toMatch(/^WATCH for your timeframes \(4h\/1D\/1h\): Trend fits, entry not confirmed/);
    expect(line.tone).toBe("muted");
    expect(line.title).toContain("Entry timing 1h: Not read - candles behind");
    expect(line.title).toContain("Score 72/100 - ranks timeframe agreement, not a probability");
    expect(line.title).toContain("Confirms: A closed 1h bar with MACD turning BUY");
    expect(setupDecisionText(setup(null), () => "")).toBeNull();
    expect(setupDecisionText(undefined, () => "")).toBeNull();
  });

  it("ranks BUY, then WATCH, then AVOID; only AVOID counts as against you - the legacy signal when there's no decision", () => {
    const of = (d: TimeframeDecisionDto | null, fit?: "AGREES" | "AGAINST") => ({ multiTimeframe: d ? setup(d) : undefined, timeframeSignal: fit ? ({ fit } as RankedOpportunityDto["timeframeSignal"]) : undefined });
    expect(timeframeFitRank(of(decision({ verdict: "BUY" }), "AGAINST"))).toBe(0);
    expect(timeframeFitRank(of(decision()))).toBe(1);
    expect(timeframeFitRank(of(decision({ verdict: "AVOID" })))).toBe(2);
    expect(timeframeFitRank(of(null, "AGAINST"))).toBe(2);
    // An entry trigger pointing the other way is a timing wait, not "against" the horizon.
    expect(againstYourTimeframes(of(decision(), "AGAINST"))).toBe(false);
    expect(againstYourTimeframes(of(decision({ verdict: "AVOID" })))).toBe(true);
    expect(againstYourTimeframes(of(null, "AGAINST"))).toBe(true);
  });

  it("the track record line splits your profile's settled setups by what it said", () => {
    const stats = (settled: number, avgPnl: number | null) => ({ settled, winRatePercent: null, totalPnl: 0, avgPnl });
    const record = { byProfile: [{ traderType: "SWING_TRADER", label: "Swing Trader", buy: stats(14, 1200), watch: stats(9, 300), avoid: stats(6, -800) }] } as unknown as TrackRecordDto;
    expect(profileRecordText(record, "SWING_TRADER")).toBe("Your Swing Trader timeframes: BUY avg +₹1,200 (14) · WATCH avg +₹300 (9) · AVOID avg -₹800 (6)");
    expect(profileRecordText(record, "SCALPER")).toBeNull();
  });
});
