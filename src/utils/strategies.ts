import type { CandlestickPoint } from "./candles";

/**
 * TradingView's built-in strategies, ported from their Pine scripts with
 * the same default inputs - and run through the same kind of order
 * handling TradingView's broker emulator uses, so a marker lands where
 * TradingView draws it:
 *
 *  - a strategy decides on a bar's close and places orders for the bars
 *    after it (`strategy.entry`), market or stop;
 *  - a market order fills at the next bar's open; a stop order fills on
 *    the first later bar whose price reaches it (at the open when the bar
 *    gaps through), walking each bar open -> nearer extreme -> farther
 *    extreme -> close, as TradingView does without the bar magnifier;
 *  - an entry in the direction already held is ignored (pyramiding 1), an
 *    opposite one reverses the position; orders persist until filled,
 *    replaced or cancelled (`strategy.cancel`).
 *
 * The `ta.*` helpers follow Pine's own definitions, warm-up included:
 * ema/rma seed from an SMA of the first `length` values, and every value is
 * `null` (Pine's `na`) until it has enough history.
 */

type Series = Array<number | null>;

export type SignalSide = "BUY" | "SELL";

export interface StrategySignal {
  /** The bar the order filled on - where TradingView draws the marker. */
  index: number;
  side: SignalSide;
  /** Fill price. */
  price: number;
}

export interface IndicatorLine {
  key: string;
  label: string;
  color: string;
  /** Histogram bars below zero use this instead of `color`. */
  negativeColor?: string;
  /** Per-bar color; the chart breaks the line wherever this changes (Pine's `plot.style_linebr`). */
  pointColors?: string[];
  values: Series;
  /** 0 = drawn over the candles, 1 = oscillator pane below them. */
  pane: 0 | 1;
  kind: "line" | "histogram";
  /** "dots": a marker per bar with no connecting line (Parabolic SAR). */
  style?: "dots";
  lineWidth?: 1 | 2 | 3 | 4;
}

export interface StrategyResult {
  signals: StrategySignal[];
  lines: IndicatorLine[];
  /** Horizontal guide levels on the oscillator pane (e.g. RSI 30/70). */
  levels: number[];
  /** Shaded band between two per-bar values on the price pane (Pine's `fill()`), colored per bar. */
  fill?: { from: Series; to: Series; colors: string[] };
}

export type StrategyId =
  | "supertrend"
  | "maCross"
  | "maPriceCross"
  | "parabolicSar"
  | "macd"
  | "rsi"
  | "stochSlow"
  | "momentum"
  | "bollinger"
  | "keltner"
  | "channelBreakout"
  | "priceChannel"
  | "voltyExpan"
  | "pivotReversal"
  | "pivotExtension"
  | "barUpDn"
  | "consecutive"
  | "insideBar"
  | "outsideBar";

export type StrategyGroup = "Trend following" | "Oscillators" | "Bands & breakouts" | "Price action";

export interface StrategyDefinition {
  id: StrategyId;
  /** TradingView's name for the built-in. */
  label: string;
  group: StrategyGroup;
  /** Inputs as TradingView's settings dialog shows them. */
  params: string;
  /** Fewest candles before the strategy can place its first order. */
  minBars: number;
  /** What a fill means, per side. */
  reason: Record<SignalSide, string>;
  run: (candles: CandlestickPoint[]) => StrategyResult;
}

const BULL = "#26a69a";
const BEAR = "#ef5350";
const BLUE = "#2962ff";
const ORANGE = "#ff6d00";
const PURPLE = "#7e57c2";
/** NSE tick size - Pine's `syminfo.mintick` for indices and F&O stocks. */
const MINTICK = 0.05;

// ---- Pine `ta.*` equivalents ------------------------------------------------

export function sma(src: Series, length: number): Series {
  return src.map((_, i) => {
    if (i + 1 < length) return null;
    let sum = 0;
    for (let j = i - length + 1; j <= i; j++) {
      const value = src[j];
      if (value === null) return null;
      sum += value;
    }
    return sum / length;
  });
}

/** Pine's recursive average: seeded with an SMA, then `alpha * src + (1 - alpha) * prev`. */
function seededAverage(src: Series, length: number, alpha: number): Series {
  const seed = sma(src, length);
  let prev: number | null = null;
  return src.map((value, i) => {
    const next = value === null ? null : prev === null ? seed[i] : alpha * value + (1 - alpha) * prev;
    prev = next;
    return next;
  });
}

export const ema = (src: Series, length: number): Series => seededAverage(src, length, 2 / (length + 1));

export const rma = (src: Series, length: number): Series => seededAverage(src, length, 1 / length);

/** `ta.tr(true)` - the first bar has no previous close, so it falls back to high - low. */
function trueRange(candles: CandlestickPoint[]): Series {
  return candles.map((bar, i) => {
    if (i === 0) return bar.high - bar.low;
    const prevClose = candles[i - 1].close;
    return Math.max(bar.high - bar.low, Math.abs(bar.high - prevClose), Math.abs(bar.low - prevClose));
  });
}

export const atr = (candles: CandlestickPoint[], length: number): Series => rma(trueRange(candles), length);

export function rsi(src: number[], length: number): Series {
  const up = rma(src.map((v, i) => (i === 0 ? null : Math.max(v - src[i - 1], 0))), length);
  const down = rma(src.map((v, i) => (i === 0 ? null : Math.max(src[i - 1] - v, 0))), length);
  // Same zero handling as TradingView's built-in RSI script:
  // `down == 0 ? 100 : up == 0 ? 0 : 100 - (100 / (1 + up / down))`.
  return up.map((u, i) => {
    const d = down[i];
    if (u === null || d === null) return null;
    if (d === 0) return 100;
    if (u === 0) return 0;
    return 100 - 100 / (1 + u / d);
  });
}

/** `ta.stdev` - population standard deviation, as Pine computes it. */
function stdev(src: Series, length: number): Series {
  const mean = sma(src, length);
  return src.map((_, i) => {
    const m = mean[i];
    if (m === null) return null;
    let sum = 0;
    for (let j = i - length + 1; j <= i; j++) sum += ((src[j] as number) - m) ** 2;
    return Math.sqrt(sum / length);
  });
}

const highest = (src: number[], length: number): Series => src.map((_, i) => (i + 1 < length ? null : Math.max(...src.slice(i - length + 1, i + 1))));
const lowest = (src: number[], length: number): Series => src.map((_, i) => (i + 1 < length ? null : Math.min(...src.slice(i - length + 1, i + 1))));

/**
 * `ta.pivothigh` / `ta.pivotlow`: on bar i, the value `right` bars back when it is the extreme of `left` bars
 * before it (strictly) and `right` bars after it - otherwise na.
 */
function pivot(src: number[], left: number, right: number, kind: "high" | "low"): Series {
  const beats = (a: number, b: number, strict: boolean) => (kind === "high" ? (strict ? a > b : a >= b) : strict ? a < b : a <= b);
  return src.map((_, i) => {
    const center = i - right;
    if (center - left < 0) return null;
    const value = src[center];
    for (let j = center - left; j < center; j++) if (!beats(value, src[j], true)) return null;
    for (let j = center + 1; j <= i; j++) if (!beats(value, src[j], false)) return null;
    return value;
  });
}

function crossover(a: Series, b: Series, i: number): boolean {
  const [a0, a1, b0, b1] = [a[i], a[i - 1], b[i], b[i - 1]];
  return a0 != null && a1 != null && b0 != null && b1 != null && a0 > b0 && a1 <= b1;
}

function crossunder(a: Series, b: Series, i: number): boolean {
  const [a0, a1, b0, b1] = [a[i], a[i - 1], b[i], b[i - 1]];
  return a0 != null && a1 != null && b0 != null && b1 != null && a0 < b0 && a1 >= b1;
}

const constant = (length: number, value: number): Series => Array.from({ length }, () => value);

/**
 * `ta.supertrend(factor, atrPeriod)`. Direction -1 is an uptrend (line
 * under price), 1 a downtrend - Pine's own convention.
 */
export function supertrend(
  candles: CandlestickPoint[],
  factor: number,
  atrPeriod: number
): { value: Series; direction: Array<1 | -1 | null> } {
  const atrValues = atr(candles, atrPeriod);
  const value: Series = [];
  const direction: Array<1 | -1 | null> = [];
  let prevUpper: number | null = null;
  let prevLower: number | null = null;
  let prevValue: number | null = null;

  candles.forEach((bar, i) => {
    const barAtr = atrValues[i];
    if (barAtr === null) {
      value.push(null);
      direction.push(null);
      return;
    }

    const src = (bar.high + bar.low) / 2;
    const prevClose = i > 0 ? candles[i - 1].close : null;
    let upper = src + factor * barAtr;
    let lower = src - factor * barAtr;
    // Bands only ever ratchet toward price, unless the previous close broke through them.
    if (prevLower !== null && !(lower > prevLower || (prevClose !== null && prevClose < prevLower))) {
      lower = prevLower;
    }
    if (prevUpper !== null && !(upper < prevUpper || (prevClose !== null && prevClose > prevUpper))) {
      upper = prevUpper;
    }

    let dir: 1 | -1;
    if (i === 0 || atrValues[i - 1] === null) dir = 1;
    else if (prevValue === prevUpper) dir = bar.close > upper ? -1 : 1;
    else dir = bar.close < lower ? 1 : -1;

    const line = dir === -1 ? lower : upper;
    value.push(line);
    direction.push(dir);
    prevUpper = upper;
    prevLower = lower;
    prevValue = line;
  });

  return { value, direction };
}

// ---- Orders and the broker emulator -----------------------------------------

/** What a strategy does on one bar's close: `strategy.entry` (market, or a stop order) or `strategy.cancel`. */
export type OrderCommand = { id: string; side: SignalSide; stop?: number; oca?: string } | { id: string; cancel: true };

interface PendingOrder {
  id: string;
  side: SignalSide;
  stop?: number;
  oca?: string;
}

/** One list of commands per bar, filled in by a strategy's logic. */
function orderBook(length: number) {
  const commands: OrderCommand[][] = Array.from({ length }, () => []);
  return {
    commands,
    entry: (i: number, id: string, side: SignalSide, options: { stop?: number | null; oca?: string } = {}) => {
      // A stop at na places nothing (Pine skips an order whose price is na).
      if (options.stop === null || (options.stop !== undefined && !Number.isFinite(options.stop))) return;
      commands[i].push({ id, side, ...(options.stop !== undefined ? { stop: options.stop } : {}), ...(options.oca ? { oca: options.oca } : {}) });
    },
    cancel: (i: number, id: string) => commands[i].push({ id, cancel: true }),
  };
}

/**
 * Fills a strategy's orders bar by bar. Orders placed on bar i's close work from bar i + 1: market orders at its
 * open, stop orders when the price path reaches them. Entries the position already holds don't fill.
 */
export function emulateOrders(candles: CandlestickPoint[], commands: OrderCommand[][]): StrategySignal[] {
  const fills: StrategySignal[] = [];
  const pending = new Map<string, PendingOrder>();
  let position: SignalSide | null = null;

  const fill = (order: PendingOrder, index: number, price: number) => {
    fills.push({ index, side: order.side, price });
    position = order.side;
    pending.delete(order.id);
    // One-cancels-all: the rest of its group goes.
    if (order.oca) for (const [id, other] of pending) if (other.oca === order.oca) pending.delete(id);
  };

  candles.forEach((bar, i) => {
    if (i > 0 && pending.size) {
      for (const order of [...pending.values()]) {
        if (order.stop === undefined && pending.has(order.id) && order.side !== position) fill(order, i, bar.open);
      }
      // TradingView's bar path: open, the nearer extreme, the farther one, close.
      const highFirst = bar.high - bar.open <= bar.open - bar.low;
      const path = [bar.open, highFirst ? bar.high : bar.low, highFirst ? bar.low : bar.high, bar.close];
      for (let step = 0; step < path.length; step++) {
        const from = step === 0 ? bar.open : path[step - 1];
        const to = path[step];
        const rising = to >= from;
        const touched = [...pending.values()]
          .filter((order) => order.stop !== undefined && order.side !== position)
          .filter((order) => {
            const stop = order.stop as number;
            // On the open itself, a stop already passed by the gap fills at the open.
            if (step === 0) return order.side === "BUY" ? stop <= bar.open : stop >= bar.open;
            return order.side === "BUY" ? rising && stop > from && stop <= to : !rising && stop < from && stop >= to;
          })
          .sort((a, b) => (rising ? (a.stop as number) - (b.stop as number) : (b.stop as number) - (a.stop as number)));
        for (const order of touched) {
          if (!pending.has(order.id) || order.side === position) continue;
          fill(order, i, step === 0 ? bar.open : (order.stop as number));
        }
      }
    }
    for (const command of commands[i] ?? []) {
      if ("cancel" in command) pending.delete(command.id);
      // An entry the position already holds isn't placed (pyramiding 1).
      else if (command.side !== position) pending.set(command.id, command);
    }
  });
  return fills;
}

// ---- Strategies -------------------------------------------------------------

const closes = (candles: CandlestickPoint[]) => candles.map((c) => c.close);
const highs = (candles: CandlestickPoint[]) => candles.map((c) => c.high);
const lows = (candles: CandlestickPoint[]) => candles.map((c) => c.low);
const priceLine = (key: string, label: string, color: string, values: Series): IndicatorLine => ({ key, label, color, values, pane: 0, kind: "line", lineWidth: 1 });
const paneLine = (key: string, label: string, color: string, values: Series): IndicatorLine => ({ key, label, color, values, pane: 1, kind: "line" });

/** Market entries on the bars where `sides` says so - the shape most built-ins share. */
function marketEntries(length: number, sides: (i: number) => SignalSide | null): OrderCommand[][] {
  const book = orderBook(length);
  for (let i = 0; i < length; i++) {
    const side = sides(i);
    if (side) book.entry(i, side === "BUY" ? "Long" : "Short", side);
  }
  return book.commands;
}

export const STRATEGIES: StrategyDefinition[] = [
  // --- Trend following ---
  {
    // "Supertrend Strategy": long on ta.change(direction) < 0, short on > 0.
    id: "supertrend",
    label: "Supertrend",
    group: "Trend following",
    params: "ATR 10, factor 3",
    minBars: 12,
    reason: {
      BUY: "Price closed above the Supertrend line - trend flipped up",
      SELL: "Price closed below the Supertrend line - trend flipped down",
    },
    run: (candles) => {
      const { value, direction } = supertrend(candles, 3, 10);
      return {
        lines: [
          {
            key: "supertrend",
            label: "Supertrend",
            color: BEAR,
            pane: 0,
            kind: "line",
            values: value,
            // One line that changes color with the trend, broken at each flip
            // instead of drawing a vertical jump between the two bands.
            pointColors: direction.map((dir) => (dir === -1 ? BULL : BEAR)),
          },
        ],
        levels: [],
        // TradingView's Supertrend shades from the middle of each candle body to the line.
        fill: {
          from: candles.map((c) => (c.open + c.close) / 2),
          to: value,
          colors: direction.map((dir) => (dir === -1 ? "rgba(38, 166, 154, 0.12)" : "rgba(239, 83, 80, 0.12)")),
        },
        signals: emulateOrders(
          candles,
          marketEntries(candles.length, (i) => {
            const [dir, prev] = [direction[i], direction[i - 1]];
            if (dir == null || prev == null || dir === prev) return null;
            return dir < prev ? "BUY" : "SELL";
          })
        ),
      };
    },
  },
  {
    // "MovingAvg2Line Cross": SMA 9 / SMA 18 crossover.
    id: "maCross",
    label: "MovingAvg2Line Cross",
    group: "Trend following",
    params: "SMA 9 / 18",
    minBars: 19,
    reason: {
      BUY: "Fast SMA 9 crossed above slow SMA 18",
      SELL: "Fast SMA 9 crossed below slow SMA 18",
    },
    run: (candles) => {
      const fast = sma(closes(candles), 9);
      const slow = sma(closes(candles), 18);
      return {
        lines: [
          { key: "fast", label: "SMA 9", color: BLUE, pane: 0, kind: "line", values: fast },
          { key: "slow", label: "SMA 18", color: ORANGE, pane: 0, kind: "line", values: slow },
        ],
        levels: [],
        signals: emulateOrders(candles, marketEntries(candles.length, (i) => (crossover(fast, slow, i) ? "BUY" : crossunder(fast, slow, i) ? "SELL" : null))),
      };
    },
  },
  {
    // "MovingAvg Cross": price closes on one side of SMA 9 for `confirmBars` bars.
    id: "maPriceCross",
    label: "MovingAvg Cross",
    group: "Trend following",
    params: "SMA 9, confirm 1 bar",
    minBars: 10,
    reason: {
      BUY: "Price closed above SMA 9",
      SELL: "Price closed below SMA 9",
    },
    run: (candles) => {
      const price = closes(candles);
      const ma = sma(price, 9);
      let bcount = 0;
      let scount = 0;
      const sides = price.map((close, i): SignalSide | null => {
        const m = ma[i];
        bcount = m !== null && close > m ? bcount + 1 : 0;
        scount = m !== null && close < m ? scount + 1 : 0;
        return bcount === 1 ? "BUY" : scount === 1 ? "SELL" : null;
      });
      return {
        lines: [{ key: "ma", label: "SMA 9", color: BLUE, pane: 0, kind: "line", values: ma }],
        levels: [],
        signals: emulateOrders(candles, marketEntries(candles.length, (i) => sides[i])),
      };
    },
  },
  {
    // "Parabolic SAR Strategy": stop orders at next bar's SAR, against the current trend.
    id: "parabolicSar",
    label: "Parabolic SAR",
    group: "Trend following",
    params: "0.02, 0.02, 0.2",
    minBars: 3,
    reason: {
      BUY: "Price rose through the Parabolic SAR stop - trend turned up",
      SELL: "Price fell through the Parabolic SAR stop - trend turned down",
    },
    run: (candles) => {
      const [start, increment, maximum] = [0.02, 0.02, 0.2];
      const book = orderBook(candles.length);
      const plotted: Series = [];
      let uptrend = false;
      let ep = NaN;
      let sar = NaN;
      let af = start;
      let nextBarSar = NaN;
      candles.forEach((bar, i) => {
        if (i === 0) {
          plotted.push(null);
          return;
        }
        let firstTrendBar = false;
        sar = nextBarSar;
        if (i === 1) {
          const prev = candles[0];
          let prevSar: number;
          let prevEp: number;
          if (bar.close > prev.close) {
            uptrend = true;
            ep = bar.high;
            prevSar = prev.low;
            prevEp = bar.high;
          } else {
            uptrend = false;
            ep = bar.low;
            prevSar = prev.high;
            prevEp = bar.low;
          }
          firstTrendBar = true;
          sar = prevSar + start * (prevEp - prevSar);
        }
        if (uptrend) {
          if (sar > bar.low) {
            firstTrendBar = true;
            uptrend = false;
            sar = Math.max(ep, bar.high);
            ep = bar.low;
            af = start;
          }
        } else if (sar < bar.high) {
          firstTrendBar = true;
          uptrend = true;
          sar = Math.min(ep, bar.low);
          ep = bar.high;
          af = start;
        }
        if (!firstTrendBar) {
          if (uptrend && bar.high > ep) {
            ep = bar.high;
            af = Math.min(af + increment, maximum);
          } else if (!uptrend && bar.low < ep) {
            ep = bar.low;
            af = Math.min(af + increment, maximum);
          }
        }
        if (uptrend) {
          sar = Math.min(sar, candles[i - 1].low);
          if (i > 1) sar = Math.min(sar, candles[i - 2].low);
        } else {
          sar = Math.max(sar, candles[i - 1].high);
          if (i > 1) sar = Math.max(sar, candles[i - 2].high);
        }
        nextBarSar = sar + af * (ep - sar);
        plotted.push(sar);
        if (uptrend) {
          book.entry(i, "ParSE", "SELL", { stop: nextBarSar });
          book.cancel(i, "ParLE");
        } else {
          book.entry(i, "ParLE", "BUY", { stop: nextBarSar });
          book.cancel(i, "ParSE");
        }
      });
      return {
        lines: [{ key: "sar", label: "SAR", color: BLUE, pane: 0, kind: "line", values: plotted, style: "dots" }],
        levels: [],
        signals: emulateOrders(candles, book.commands),
      };
    },
  },

  // --- Oscillators ---
  {
    // "MACD Strategy": long when the MACD - signal histogram crosses above 0, short below.
    id: "macd",
    label: "MACD",
    group: "Oscillators",
    params: "12, 26, 9",
    minBars: 35,
    reason: {
      BUY: "MACD crossed above its signal line",
      SELL: "MACD crossed below its signal line",
    },
    run: (candles) => {
      const fast = ema(closes(candles), 12);
      const slow = ema(closes(candles), 26);
      const macd = fast.map((f, i) => (f === null || slow[i] === null ? null : f - (slow[i] as number)));
      const signal = ema(macd, 9);
      const delta = macd.map((m, i) => (m === null || signal[i] === null ? null : m - (signal[i] as number)));
      const zero = constant(delta.length, 0);
      return {
        lines: [
          { key: "hist", label: "Histogram", color: BULL, negativeColor: BEAR, pane: 1, kind: "histogram", values: delta },
          { key: "macd", label: "MACD", color: BLUE, pane: 1, kind: "line", values: macd },
          { key: "signal", label: "Signal", color: ORANGE, pane: 1, kind: "line", values: signal },
        ],
        levels: [0],
        signals: emulateOrders(candles, marketEntries(candles.length, (i) => (crossover(delta, zero, i) ? "BUY" : crossunder(delta, zero, i) ? "SELL" : null))),
      };
    },
  },
  {
    // "RSI Strategy": long when RSI crosses back above 30, short when it crosses back below 70.
    id: "rsi",
    label: "RSI",
    group: "Oscillators",
    params: "14, 30 / 70",
    minBars: 16,
    reason: {
      BUY: "RSI crossed back above 30 - leaving oversold",
      SELL: "RSI crossed back below 70 - leaving overbought",
    },
    run: (candles) => {
      const values = rsi(closes(candles), 14);
      const overSold = constant(values.length, 30);
      const overBought = constant(values.length, 70);
      return {
        lines: [{ key: "rsi", label: "RSI 14", color: PURPLE, pane: 1, kind: "line", values }],
        levels: [30, 70],
        signals: emulateOrders(candles, marketEntries(candles.length, (i) => (crossover(values, overSold, i) ? "BUY" : crossunder(values, overBought, i) ? "SELL" : null))),
      };
    },
  },
  {
    // "Stochastic Slow Strategy": %K crossing %D below 20 / above 80.
    id: "stochSlow",
    label: "Stochastic Slow",
    group: "Oscillators",
    params: "14, 3, 3 · 80 / 20",
    minBars: 20,
    reason: {
      BUY: "Stochastic %K crossed above %D below 20 - oversold turn",
      SELL: "Stochastic %K crossed below %D above 80 - overbought turn",
    },
    run: (candles) => {
      const hh = highest(highs(candles), 14);
      const ll = lowest(lows(candles), 14);
      const raw = candles.map((bar, i) => (hh[i] === null || ll[i] === null || hh[i] === ll[i] ? null : (100 * (bar.close - (ll[i] as number))) / ((hh[i] as number) - (ll[i] as number))));
      const k = sma(raw, 3);
      const d = sma(k, 3);
      return {
        lines: [paneLine("k", "%K", BLUE, k), paneLine("d", "%D", ORANGE, d)],
        levels: [80, 20],
        signals: emulateOrders(
          candles,
          marketEntries(candles.length, (i) => {
            const [kv, dv] = [k[i], d[i]];
            if (kv === null || dv === null) return null;
            if (crossover(k, d, i) && kv < 20) return "BUY";
            if (crossunder(k, d, i) && kv > 80) return "SELL";
            return null;
          })
        ),
      };
    },
  },
  {
    // "Momentum Strategy": stop entries one tick past the bar while momentum and its change agree.
    id: "momentum",
    label: "Momentum",
    group: "Oscillators",
    params: "12",
    minBars: 14,
    reason: {
      BUY: "Momentum rising - price broke above the last bar's high",
      SELL: "Momentum falling - price broke below the last bar's low",
    },
    run: (candles) => {
      const length = 12;
      const price = closes(candles);
      const mom0: Series = price.map((value, i) => (i < length ? null : value - price[i - length]));
      const mom1: Series = mom0.map((value, i) => (value === null || i === 0 || mom0[i - 1] === null ? null : value - (mom0[i - 1] as number)));
      const book = orderBook(candles.length);
      candles.forEach((bar, i) => {
        const [m0, m1] = [mom0[i], mom1[i]];
        if (m0 !== null && m1 !== null && m0 > 0 && m1 > 0) book.entry(i, "MomLE", "BUY", { stop: bar.high + MINTICK });
        else book.cancel(i, "MomLE");
        if (m0 !== null && m1 !== null && m0 < 0 && m1 < 0) book.entry(i, "MomSE", "SELL", { stop: bar.low - MINTICK });
        else book.cancel(i, "MomSE");
      });
      return { lines: [paneLine("mom", "Momentum", BLUE, mom0)], levels: [0], signals: emulateOrders(candles, book.commands) };
    },
  },

  // --- Bands & breakouts ---
  {
    // "Bollinger Bands Strategy": after closing back inside a band, a stop order at that band.
    id: "bollinger",
    label: "Bollinger Bands",
    group: "Bands & breakouts",
    params: "20, 2",
    minBars: 21,
    reason: {
      BUY: "Closed back above the lower Bollinger Band, then traded through it",
      SELL: "Closed back below the upper Bollinger Band, then traded through it",
    },
    run: (candles) => {
      const price = closes(candles);
      const basis = sma(price, 20);
      const dev = stdev(price, 20);
      const upper = basis.map((b, i) => (b === null || dev[i] === null ? null : b + 2 * (dev[i] as number)));
      const lower = basis.map((b, i) => (b === null || dev[i] === null ? null : b - 2 * (dev[i] as number)));
      const book = orderBook(candles.length);
      candles.forEach((_, i) => {
        if (crossover(price, lower, i)) book.entry(i, "BBandLE", "BUY", { stop: lower[i], oca: "BollingerBands" });
        else book.cancel(i, "BBandLE");
        if (crossunder(price, upper, i)) book.entry(i, "BBandSE", "SELL", { stop: upper[i], oca: "BollingerBands" });
        else book.cancel(i, "BBandSE");
      });
      return {
        lines: [priceLine("upper", "Upper", BLUE, upper), priceLine("basis", "Basis", ORANGE, basis), priceLine("lower", "Lower", BLUE, lower)],
        levels: [],
        signals: emulateOrders(candles, book.commands),
      };
    },
  },
  {
    // "Keltner Channels Strategy": a close outside the channel arms a stop one tick past that bar.
    id: "keltner",
    label: "Keltner Channels",
    group: "Bands & breakouts",
    params: "EMA 20, ATR 10 × 2",
    minBars: 21,
    reason: {
      BUY: "Closed above the upper Keltner band, then broke that bar's high",
      SELL: "Closed below the lower Keltner band, then broke that bar's low",
    },
    run: (candles) => {
      const src = closes(candles);
      const ma = ema(src, 20);
      const range = atr(candles, 10);
      const upper = ma.map((m, i) => (m === null || range[i] === null ? null : m + 2 * (range[i] as number)));
      const lower = ma.map((m, i) => (m === null || range[i] === null ? null : m - 2 * (range[i] as number)));
      const book = orderBook(candles.length);
      let bprice = 0;
      let sprice = 0;
      let crossBcond = false;
      let crossScond = false;
      candles.forEach((bar, i) => {
        const crossUpper = crossover(src, upper, i);
        const crossLower = crossunder(src, lower, i);
        if (crossUpper) bprice = bar.high + MINTICK;
        if (crossLower) sprice = bar.low - MINTICK;
        if (crossUpper) crossBcond = true;
        if (crossLower) crossScond = true;
        const m = ma[i];
        if (crossBcond && m !== null && (bar.close < m || bar.high >= bprice)) book.cancel(i, "KltChLE");
        if (crossUpper) book.entry(i, "KltChLE", "BUY", { stop: bprice });
        if (crossScond && m !== null && (bar.close > m || bar.low <= sprice)) book.cancel(i, "KltChSE");
        if (crossLower) book.entry(i, "KltChSE", "SELL", { stop: sprice });
      });
      return {
        lines: [priceLine("upper", "Upper", BLUE, upper), priceLine("basis", "Basis", BLUE, ma), priceLine("lower", "Lower", BLUE, lower)],
        levels: [],
        signals: emulateOrders(candles, book.commands),
      };
    },
  },
  {
    // "ChannelBreakOutStrategy": stops one tick past the 5-bar high and low, always working.
    id: "channelBreakout",
    label: "Channel BreakOut",
    group: "Bands & breakouts",
    params: "5",
    minBars: 6,
    reason: {
      BUY: "Broke above the 5-bar high",
      SELL: "Broke below the 5-bar low",
    },
    run: (candles) => {
      const length = 5;
      const up = highest(highs(candles), length);
      const down = lowest(lows(candles), length);
      const book = orderBook(candles.length);
      candles.forEach((_, i) => {
        if (i >= length && up[i] !== null) book.entry(i, "ChBrkLE", "BUY", { stop: (up[i] as number) + MINTICK });
        if (down[i] !== null) book.entry(i, "ChBrkSE", "SELL", { stop: (down[i] as number) - MINTICK });
      });
      return { lines: [priceLine("up", "Upper", BLUE, up), priceLine("down", "Lower", BLUE, down)], levels: [], signals: emulateOrders(candles, book.commands) };
    },
  },
  {
    // "Price Channel Strategy": stops at the 20-bar high and low.
    id: "priceChannel",
    label: "Price Channel",
    group: "Bands & breakouts",
    params: "20",
    minBars: 22,
    reason: {
      BUY: "Reached the 20-bar high",
      SELL: "Reached the 20-bar low",
    },
    run: (candles) => {
      const length = 20;
      const hh = highest(highs(candles), length);
      const ll = lowest(lows(candles), length);
      const book = orderBook(candles.length);
      candles.forEach((_, i) => {
        if (i < length) return;
        book.entry(i, "PChLE", "BUY", { stop: hh[i] });
        book.entry(i, "PChSE", "SELL", { stop: ll[i] });
      });
      return { lines: [priceLine("hh", "Upper", BLUE, hh), priceLine("ll", "Lower", BLUE, ll)], levels: [], signals: emulateOrders(candles, book.commands) };
    },
  },
  {
    // "Volty Expan Close Strategy": stops 0.75 x the 5-bar average range away from the close.
    id: "voltyExpan",
    label: "Volty Expan Close",
    group: "Bands & breakouts",
    params: "5, 0.75 ATR",
    minBars: 7,
    reason: {
      BUY: "Moved up more than 0.75 × its average range from the last close",
      SELL: "Moved down more than 0.75 × its average range from the last close",
    },
    run: (candles) => {
      const length = 5;
      const atrs = sma(trueRange(candles), length).map((value) => (value === null ? null : value * 0.75));
      const book = orderBook(candles.length);
      candles.forEach((bar, i) => {
        const a = atrs[i];
        if (i < length || a === null) return;
        book.entry(i, "VltClsLE", "BUY", { stop: bar.close + a });
        book.entry(i, "VltClsSE", "SELL", { stop: bar.close - a });
      });
      return { lines: [], levels: [], signals: emulateOrders(candles, book.commands) };
    },
  },
  {
    // "Pivot Reversal Strategy": a stop one tick past the latest confirmed swing high / low.
    id: "pivotReversal",
    label: "Pivot Reversal",
    group: "Bands & breakouts",
    params: "4 / 2",
    minBars: 8,
    reason: {
      BUY: "Broke above the last swing high",
      SELL: "Broke below the last swing low",
    },
    run: (candles) => {
      const swh = pivot(highs(candles), 4, 2, "high");
      const swl = pivot(lows(candles), 4, 2, "low");
      const book = orderBook(candles.length);
      let hprice = 0;
      let lprice = 0;
      let le = false;
      let se = false;
      candles.forEach((bar, i) => {
        if (swh[i] !== null) hprice = swh[i] as number;
        le = swh[i] !== null ? true : le && bar.high > hprice ? false : le;
        if (le) book.entry(i, "PivRevLE", "BUY", { stop: hprice + MINTICK });
        if (swl[i] !== null) lprice = swl[i] as number;
        se = swl[i] !== null ? true : se && bar.low < lprice ? false : se;
        if (se) book.entry(i, "PivRevSE", "SELL", { stop: lprice - MINTICK });
      });
      return { lines: [], levels: [], signals: emulateOrders(candles, book.commands) };
    },
  },

  // --- Price action ---
  {
    // "Pivot Extension Strategy": long at a confirmed swing low, short at a swing high.
    id: "pivotExtension",
    label: "Pivot Extension",
    group: "Price action",
    params: "4 / 2",
    minBars: 8,
    reason: {
      BUY: "A swing low was confirmed",
      SELL: "A swing high was confirmed",
    },
    run: (candles) => {
      const ph = pivot(highs(candles), 4, 2, "high");
      const pl = pivot(lows(candles), 4, 2, "low");
      // Both on one bar: the short is placed last and wins, as in the script.
      return { lines: [], levels: [], signals: emulateOrders(candles, marketEntries(candles.length, (i) => (ph[i] !== null ? "SELL" : pl[i] !== null ? "BUY" : null))) };
    },
  },
  {
    // "BarUpDn Strategy": a bar opening above the last close and closing above its open (and the mirror).
    id: "barUpDn",
    label: "BarUpDn",
    group: "Price action",
    params: "",
    minBars: 2,
    reason: {
      BUY: "Opened above the last close and closed higher",
      SELL: "Opened below the last close and closed lower",
    },
    run: (candles) => ({
      lines: [],
      levels: [],
      signals: emulateOrders(
        candles,
        marketEntries(candles.length, (i) => {
          if (i === 0) return null;
          const [bar, prev] = [candles[i], candles[i - 1]];
          if (bar.close < bar.open && bar.open < prev.close) return "SELL";
          if (bar.close > bar.open && bar.open > prev.close) return "BUY";
          return null;
        })
      ),
    }),
  },
  {
    // "Consecutive Up/Down Strategy": three closes in a row the same way.
    id: "consecutive",
    label: "Consecutive Up/Down",
    group: "Price action",
    params: "3 / 3",
    minBars: 4,
    reason: {
      BUY: "Three higher closes in a row",
      SELL: "Three lower closes in a row",
    },
    run: (candles) => {
      let ups = 0;
      let dns = 0;
      const sides = candles.map((bar, i): SignalSide | null => {
        ups = i > 0 && bar.close > candles[i - 1].close ? ups + 1 : 0;
        dns = i > 0 && bar.close < candles[i - 1].close ? dns + 1 : 0;
        return dns >= 3 ? "SELL" : ups >= 3 ? "BUY" : null;
      });
      return { lines: [], levels: [], signals: emulateOrders(candles, marketEntries(candles.length, (i) => sides[i])) };
    },
  },
  {
    // "InSide Bar Strategy": an inside bar, entered in the direction it closed.
    id: "insideBar",
    label: "InSide Bar",
    group: "Price action",
    params: "",
    minBars: 2,
    reason: {
      BUY: "An inside bar that closed up",
      SELL: "An inside bar that closed down",
    },
    run: (candles) => ({
      lines: [],
      levels: [],
      signals: emulateOrders(
        candles,
        marketEntries(candles.length, (i) => {
          if (i === 0) return null;
          const [bar, prev] = [candles[i], candles[i - 1]];
          if (!(bar.high < prev.high && bar.low > prev.low)) return null;
          return bar.close > bar.open ? "BUY" : bar.close < bar.open ? "SELL" : null;
        })
      ),
    }),
  },
  {
    // "OutSide Bar Strategy": an outside bar, entered in the direction it closed.
    id: "outsideBar",
    label: "OutSide Bar",
    group: "Price action",
    params: "",
    minBars: 2,
    reason: {
      BUY: "An outside bar that closed up",
      SELL: "An outside bar that closed down",
    },
    run: (candles) => ({
      lines: [],
      levels: [],
      signals: emulateOrders(
        candles,
        marketEntries(candles.length, (i) => {
          if (i === 0) return null;
          const [bar, prev] = [candles[i], candles[i - 1]];
          if (!(bar.high > prev.high && bar.low < prev.low)) return null;
          return bar.close > bar.open ? "BUY" : bar.close < bar.open ? "SELL" : null;
        })
      ),
    }),
  },
];

export const STRATEGY_GROUPS: StrategyGroup[] = ["Trend following", "Oscillators", "Bands & breakouts", "Price action"];
