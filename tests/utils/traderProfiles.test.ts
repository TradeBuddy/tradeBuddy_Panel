import { describe, expect, it } from "vitest";
import { TRADER_PROFILES, traderProfileFor } from "../../src/utils/traderProfiles";
import { STRATEGIES } from "../../src/utils/strategies";
import { TIMEFRAMES, timeframeFor } from "../../src/utils/timeframes";

/** Roughly how many bars `days` of history gives at an interval (NSE: 6h15m sessions, ~250 a year). */
function approxBars(interval: string, days: number): number {
  const sessions = (days * 250) / 365;
  switch (interval) {
    case "1hour":
      return sessions * 6;
    case "day":
      return sessions;
    case "week":
      return days / 7;
    default:
      return sessions * (375 / Number(interval.replace("minute", "")));
  }
}

describe("trader profiles", () => {
  it("covers all eight trader types once", () => {
    expect(new Set(TRADER_PROFILES.map((p) => p.value)).size).toBe(8);
  });

  it.each(TRADER_PROFILES.map((p) => [p.title, p] as const))(
    "%s opens on a real timeframe with enough history for its strategy to signal past warm-up",
    (_title, profile) => {
      const timeframe = timeframeFor(profile.interval);
      const strategy = STRATEGIES.find((s) => s.id === profile.strategy);
      expect(timeframe).not.toBeNull();
      expect(strategy).toBeDefined();
      // ~45 bars of warm-up before signals match TradingView, then room to actually signal.
      expect(approxBars(timeframe!.interval, timeframe!.days)).toBeGreaterThan(strategy!.minBars + 45);
    }
  );

  it("faster styles get faster candles", () => {
    const ms = (value: Parameters<typeof traderProfileFor>[0]) => timeframeFor(traderProfileFor(value)!.interval)!.intervalMs;
    expect(ms("SCALPER")).toBeLessThan(ms("INTRADAY_TRADER"));
    expect(ms("INTRADAY_TRADER")).toBeLessThan(ms("SWING_TRADER"));
    expect(ms("SWING_TRADER")).toBeLessThan(ms("POSITIONAL_TRADER"));
    expect(ms("POSITIONAL_TRADER")).toBeLessThan(ms("LONG_TERM_INVESTOR"));
  });

  it("no trader type -> no profile", () => {
    expect(traderProfileFor(null)).toBeNull();
    expect(traderProfileFor(undefined)).toBeNull();
  });

  it("timeframe tabs are in ascending order", () => {
    const widths = TIMEFRAMES.map((tf) => tf.intervalMs);
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
  });
});
