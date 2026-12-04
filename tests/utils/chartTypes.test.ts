import { describe, expect, it } from "vitest";
import { CHART_TYPES, heikinAshi, isTimeBased, kagi, lineBreak, renko, toDisplayBars } from "../../src/utils/chartTypes";
import type { CandlestickPoint } from "../../src/utils/candles";

const bar = (i: number, open: number, high: number, low: number, close: number): CandlestickPoint => ({
  timestamp: new Date(Date.UTC(2026, 9, 27, 3, 45 + i)).toISOString(),
  open,
  high,
  low,
  close,
});
const closesOnly = (closes: number[]) => closes.map((c, i) => bar(i, c, c, c, c));
const ascending = (bars: CandlestickPoint[]) => bars.every((b, i) => i === 0 || b.timestamp > bars[i - 1].timestamp);

describe("Heikin Ashi", () => {
  it("averages OHLC for the close and seeds the open from the first body", () => {
    const [first, second] = heikinAshi([bar(0, 10, 14, 8, 12), bar(1, 12, 16, 11, 15)]);
    expect(first).toMatchObject({ open: 11, close: 11, high: 14, low: 8 });
    expect(second.open).toBe((11 + 11) / 2);
    expect(second.close).toBe((12 + 16 + 11 + 15) / 4);
    expect(second.high).toBe(16);
  });
});

describe("Renko", () => {
  it("adds one box per full box of travel, and several in one candle with ascending times", () => {
    const bricks = renko(closesOnly([100, 101, 102.5, 106.2]), 2);
    expect(bricks.map((b) => [b.open, b.close])).toEqual([[100, 102], [102, 104], [104, 106]]);
    expect(ascending(bricks)).toBe(true);
  });

  it("needs two boxes against the trend to reverse", () => {
    const bricks = renko(closesOnly([100, 104, 101, 99.5]), 2);
    // Up to 104; 101 isn't 2 boxes below the last box's top (104) -> nothing; 99.5 <= 102 - 2 -> one down box from 102.
    expect(bricks.map((b) => [b.open, b.close])).toEqual([[100, 102], [102, 104], [102, 100]]);
  });
});

describe("Line break", () => {
  it("continues on new closes and reverses only past the last three lines, from the last line's bottom", () => {
    const lines = lineBreak(closesOnly([100, 101, 102, 103, 102.5, 99]));
    expect(lines.map((l) => [l.open, l.close])).toEqual([
      [100, 101],
      [101, 102],
      [102, 103],
      [102, 99],
    ]);
  });
});

describe("Kagi", () => {
  it("extends with the move, turns on a reversal, and goes yin below the last waist", () => {
    const points = kagi(closesOnly([100, 103, 105, 102, 104.5, 106, 103.5, 100]), 2);
    expect(points.map((p) => p.close)).toEqual([100, 105, 102, 106, 100]);
    expect(points.at(-1)?.trend).toBe("yin");
    expect(points[3].trend).toBe("yang");
  });
});

describe("chart types", () => {
  it("time-based types keep one bar per candle; price-based ones are flagged", () => {
    const candles = closesOnly([100, 101, 103, 99, 104]);
    for (const type of CHART_TYPES.filter(isTimeBased)) {
      expect(toDisplayBars(candles, type)).toHaveLength(candles.length);
    }
    expect(CHART_TYPES.filter((type) => !isTimeBased(type))).toEqual(["renko", "lineBreak", "kagi"]);
  });
});
