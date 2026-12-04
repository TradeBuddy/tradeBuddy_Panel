import { describe, expect, it } from "vitest";
import { STRATEGIES, STRATEGY_GROUPS, emulateOrders, ema, rma, rsi, sma, supertrend, type OrderCommand } from "../../src/utils/strategies";
import { withLiveBar, type CandlestickPoint } from "../../src/utils/candles";

function bars(closes: number[]): CandlestickPoint[] {
  return closes.map((close, i) => {
    const open = i === 0 ? close : closes[i - 1];
    return {
      timestamp: new Date(Date.UTC(2026, 9, 1, 3, 45 + i)).toISOString(),
      open,
      high: Math.max(open, close) + 0.5,
      low: Math.min(open, close) - 0.5,
      close,
      volume: 1000,
    };
  });
}

const range = (from: number, step: number, count: number) => Array.from({ length: count }, (_, i) => from + i * step);

/** Down, then up, then down again - every strategy should flip both ways on it. */
const reversal = [...range(200, -2, 40), ...range(122, 3, 40), ...range(239, -3, 40)];

function strategy(id: string) {
  const found = STRATEGIES.find((s) => s.id === id);
  if (!found) throw new Error(`no strategy ${id}`);
  return found;
}

describe("Pine ta.* helpers", () => {
  it("sma is na until the window is full", () => {
    expect(sma([1, 2, 3, 4], 3)).toEqual([null, null, 2, 3]);
  });

  it("ema seeds from an sma, then recurses with alpha 2/(n+1)", () => {
    expect(ema([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("rma seeds from an sma, then recurses with alpha 1/n", () => {
    const values = rma([1, 2, 3, 4, 5], 3);
    expect(values.slice(0, 3)).toEqual([null, null, 2]);
    expect(values[3]).toBeCloseTo(8 / 3);
    expect(values[4]).toBeCloseTo(31 / 9);
  });

  it("rsi is 100 on a straight rise and 0 on a straight fall, na during warm-up", () => {
    const up = rsi(range(100, 1, 20), 14);
    expect(up.slice(0, 14).every((v) => v === null)).toBe(true);
    expect(up[14]).toBe(100);
    expect(rsi(range(100, -1, 20), 14)[19]).toBe(0);
  });

  it("rsi reads 100 on a completely flat stretch, like TradingView's built-in", () => {
    expect(rsi(new Array(20).fill(100), 14)[19]).toBe(100);
  });

  it("supertrend starts in a downtrend and flips to an uptrend once price clears the upper band", () => {
    const { direction, value } = supertrend(bars([...range(100, -1, 20), ...range(81, 4, 15)]), 3, 10);
    expect(direction.slice(0, 9).every((d) => d === null)).toBe(true);
    expect(direction[9]).toBe(1);
    expect(direction[direction.length - 1]).toBe(-1);
    // In an uptrend the line sits under price.
    const last = direction.length - 1;
    expect(value[last]!).toBeLessThan(81 + 14 * 4);
  });
});

describe("strategies", () => {
  it.each(["supertrend", "maCross", "rsi", "macd"])("%s is long by the top of the rally and short by the end of the drop", (id) => {
    const candles = bars(reversal);
    const { signals } = strategy(id).run(candles);
    // The rally runs from bar 40 to 79, the second drop from bar 80.
    const positionAt = (index: number) => signals.filter((s) => s.index <= index).pop();
    expect(positionAt(80)?.side).toBe("BUY");
    const exit = positionAt(candles.length - 1);
    expect(exit?.side).toBe("SELL");
    expect(exit!.index).toBeGreaterThanOrEqual(81);
    // A market order fills at the open of the bar after the one it was decided on - TradingView's marker bar.
    expect(exit!.price).toBe(candles[exit!.index].open);
  });

  it("all of TradingView's built-in strategies are here, each in a menu group", () => {
    expect(STRATEGIES.map((s) => s.id).sort()).toEqual(
      ["barUpDn", "bollinger", "channelBreakout", "consecutive", "insideBar", "keltner", "maCross", "maPriceCross", "macd", "momentum", "outsideBar", "parabolicSar", "pivotExtension", "pivotReversal", "priceChannel", "rsi", "stochSlow", "supertrend", "voltyExpan"].sort()
    );
    for (const definition of STRATEGIES) expect(STRATEGY_GROUPS).toContain(definition.group);
  });

  // Deterministic choppy walk - lots of raw crossings, gaps and breakouts.
  let seed = 7;
  const choppy = Array.from({ length: 400 }, () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }).reduce<number[]>((acc, r) => [...acc, (acc[acc.length - 1] ?? 100) + (r - 0.5) * 4], []);

  // Real-looking bars: opens gap from the last close, wicks of varying length (inside / outside bars happen).
  const choppyBars: CandlestickPoint[] = choppy.map((close, i) => {
    const r = (k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    const open = (choppy[i - 1] ?? close) + (r(1) - 0.5) * 2;
    return { timestamp: new Date(Date.UTC(2026, 9, 1, 3, 45 + i)).toISOString(), open, close, high: Math.max(open, close) + r(2) * 3, low: Math.min(open, close) - r(3) * 3 };
  });

  it.each(STRATEGIES.map((s) => s.id))("%s never repeats an entry in the direction it's already in, and fills inside the bar", (id) => {
    // Keltner needs a close outside 2 x ATR - a trend, which a long-wicked random walk never makes.
    const candles = id === "keltner" ? bars(reversal) : choppyBars;
    const { signals } = strategy(id).run(candles);
    expect(signals.length).toBeGreaterThanOrEqual(2);
    signals.forEach((signal, i) => {
      if (i > 0) expect(signal.side).not.toBe(signals[i - 1].side);
      expect(signal.index).toBeGreaterThan(0);
      const bar = candles[signal.index];
      expect(signal.price).toBeGreaterThanOrEqual(bar.low - 1e-9);
      expect(signal.price).toBeLessThanOrEqual(bar.high + 1e-9);
    });
  });

  it("gives no signal before it has its warm-up bars", () => {
    for (const definition of STRATEGIES) {
      const { signals } = definition.run(bars(reversal.slice(0, definition.minBars - 1)));
      expect(signals, definition.id).toEqual([]);
    }
  });

  it("returns one value per candle for every indicator line", () => {
    const candles = bars(reversal);
    for (const definition of STRATEGIES) {
      for (const line of definition.run(candles).lines) {
        expect(line.values).toHaveLength(candles.length);
      }
    }
  });

  it("Channel BreakOut buys one tick above the 5-bar high, on the bar that reaches it", () => {
    const closes = [100, 101, 100, 101, 100, 101, 100, 101, 108];
    const candles = bars(closes);
    const { signals } = strategy("channelBreakout").run(candles);
    const buy = signals.find((s) => s.side === "BUY")!;
    expect(buy.index).toBe(8);
    // Highs of bars 3-7 top out at 101.5 (close 101 + 0.5): the stop sits at 101.55.
    expect(buy.price).toBeCloseTo(101.55, 6);
  });

  it("InSide Bar enters on the next open in the direction the inside bar closed", () => {
    const candles: CandlestickPoint[] = [
      { timestamp: "2026-10-01T03:45:00Z", open: 100, high: 110, low: 90, close: 105 },
      { timestamp: "2026-10-01T03:46:00Z", open: 101, high: 104, low: 96, close: 103 },
      { timestamp: "2026-10-01T03:47:00Z", open: 102, high: 106, low: 101, close: 104 },
    ];
    expect(strategy("insideBar").run(candles).signals).toEqual([{ index: 2, side: "BUY", price: 102 }]);
  });
});

describe("order emulation (TradingView's broker emulator)", () => {
  const bar = (open: number, high: number, low: number, close: number, i: number): CandlestickPoint => ({ timestamp: new Date(Date.UTC(2026, 9, 1, 3, 45 + i)).toISOString(), open, high, low, close });
  const series = (rows: Array<[number, number, number, number]>) => rows.map((row, i) => bar(...row, i));
  const book = (length: number, at: Record<number, OrderCommand[]>) => Array.from({ length }, (_, i) => at[i] ?? []);

  it("a market order placed on a close fills at the next open", () => {
    const candles = series([[100, 101, 99, 100], [102, 103, 101, 102], [103, 104, 102, 103]]);
    expect(emulateOrders(candles, book(3, { 0: [{ id: "L", side: "BUY" }] }))).toEqual([{ index: 1, side: "BUY", price: 102 }]);
  });

  it("a stop waits until price reaches it, fills at the stop - or at the open when the bar gaps past it", () => {
    const candles = series([[100, 101, 99, 100], [100, 104, 99, 103], [103, 108, 102, 107], [112, 113, 111, 112]]);
    expect(emulateOrders(candles, book(4, { 0: [{ id: "L", side: "BUY", stop: 106 }] }))).toEqual([{ index: 2, side: "BUY", price: 106 }]);
    expect(emulateOrders(candles, book(4, { 0: [{ id: "L", side: "BUY", stop: 110 }] }))).toEqual([{ index: 3, side: "BUY", price: 112 }]);
    // Cancelled before it was reached: nothing.
    expect(emulateOrders(candles, book(4, { 0: [{ id: "L", side: "BUY", stop: 106 }], 1: [{ id: "L", cancel: true }] }))).toEqual([]);
  });

  it("an entry the position already holds is ignored; the opposite one reverses", () => {
    const candles = series([[100, 101, 99, 100], [100, 101, 99, 100], [100, 101, 99, 100], [100, 101, 99, 100]]);
    const fills = emulateOrders(candles, book(4, { 0: [{ id: "L", side: "BUY" }], 1: [{ id: "L2", side: "BUY" }], 2: [{ id: "S", side: "SELL" }] }));
    expect(fills.map((f) => [f.index, f.side])).toEqual([[1, "BUY"], [3, "SELL"]]);
  });

  it("two stops in one bar fill in the order the bar's path reaches them", () => {
    // Open nearer the high: open -> high -> low -> close, so the buy stop fills first, then the sell reverses it.
    const highFirst = series([[100, 101, 99, 100], [100, 104, 94, 95]]);
    const both = { 0: [{ id: "L", side: "BUY", stop: 103 }, { id: "S", side: "SELL", stop: 96 }] as OrderCommand[] };
    expect(emulateOrders(highFirst, book(2, both)).map((f) => [f.side, f.price])).toEqual([["BUY", 103], ["SELL", 96]]);
    const lowFirst = series([[100, 101, 99, 100], [100, 106, 97, 105]]);
    expect(emulateOrders(lowFirst, book(2, { 0: [{ id: "L", side: "BUY", stop: 103 }, { id: "S", side: "SELL", stop: 98 }] })).map((f) => [f.side, f.price])).toEqual([["SELL", 98], ["BUY", 103]]);
  });

  it("one-cancels-all: a filled order takes the rest of its group with it", () => {
    const candles = series([[100, 101, 99, 100], [100, 104, 99, 103], [103, 104, 90, 91]]);
    const fills = emulateOrders(candles, book(3, { 0: [{ id: "L", side: "BUY", stop: 103, oca: "g" }, { id: "S", side: "SELL", stop: 92, oca: "g" }] }));
    expect(fills).toEqual([{ index: 1, side: "BUY", price: 103 }]);
  });
});

describe("withLiveBar", () => {
  const start = Date.UTC(2026, 9, 1, 3, 45);
  const candles: CandlestickPoint[] = [
    { timestamp: new Date(start).toISOString(), open: 10, high: 11, low: 9, close: 10.5 },
    { timestamp: new Date(start + 60_000).toISOString(), open: 10.5, high: 11, low: 10, close: 10.8 },
  ];

  it("melts the live price into a still-forming last bar", () => {
    const { candles: live, isFeedStale } = withLiveBar(candles, 12, 60_000, start + 90_000);
    expect(isFeedStale).toBe(false);
    expect(live).toHaveLength(2);
    expect(live[1]).toMatchObject({ close: 12, high: 12, low: 10 });
  });

  it("appends a separate bar instead of stretching a stale one", () => {
    const { candles: live, isFeedStale } = withLiveBar(candles, 12, 60_000, start + 10 * 60_000);
    expect(isFeedStale).toBe(true);
    expect(live).toHaveLength(3);
    expect(live[1].close).toBe(10.8);
    expect(live[2]).toMatchObject({ open: 12, close: 12 });
  });
});
