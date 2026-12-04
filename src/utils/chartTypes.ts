import type { CandlestickPoint } from "./candles";
import { atr } from "./strategies";

export type ChartType =
  | "bars"
  | "candles"
  | "hollowCandles"
  | "line"
  | "lineMarkers"
  | "stepLine"
  | "area"
  | "hlcArea"
  | "baseline"
  | "columns"
  | "highLow"
  | "heikinAshi"
  | "renko"
  | "lineBreak"
  | "kagi";

export interface ChartBar extends CandlestickPoint {
  /** Kagi only: yang (thick, rising past the last shoulder) or yin (falling past the last waist). */
  trend?: "yang" | "yin";
}

/** TradingView's chart-type menu, same grouping and order (minus the types that need tick-level volume data). */
export const CHART_TYPE_GROUPS: Array<{ label: string; types: Array<{ value: ChartType; label: string }> }> = [
  {
    label: "Bars & candles",
    types: [
      { value: "bars", label: "Bars" },
      { value: "candles", label: "Candles" },
      { value: "hollowCandles", label: "Hollow candles" },
    ],
  },
  {
    label: "Lines",
    types: [
      { value: "line", label: "Line" },
      { value: "lineMarkers", label: "Line with markers" },
      { value: "stepLine", label: "Step line" },
    ],
  },
  {
    label: "Areas",
    types: [
      { value: "area", label: "Area" },
      { value: "hlcArea", label: "HLC area" },
      { value: "baseline", label: "Baseline" },
    ],
  },
  {
    label: "Columns",
    types: [
      { value: "columns", label: "Columns" },
      { value: "highLow", label: "High-low" },
    ],
  },
  {
    label: "Price-based",
    types: [
      { value: "heikinAshi", label: "Heikin Ashi" },
      { value: "renko", label: "Renko" },
      { value: "lineBreak", label: "Line break" },
      { value: "kagi", label: "Kagi" },
    ],
  },
];

export const CHART_TYPES: ChartType[] = CHART_TYPE_GROUPS.flatMap((group) => group.types.map((type) => type.value));

/**
 * Renko, Line break and Kagi draw a new box/line only when price moves
 * enough, not once per candle - their x-axis isn't time, so per-candle
 * overlays (strategy lines, volume) can't be lined up with them.
 */
export function isTimeBased(type: ChartType): boolean {
  return type !== "renko" && type !== "lineBreak" && type !== "kagi";
}

/**
 * TradingView's Heikin Ashi: haClose = OHLC average, haOpen = midpoint of
 * the previous HA body (seeded with (open + close) / 2), high/low widened
 * to cover both.
 */
export function heikinAshi(candles: CandlestickPoint[]): CandlestickPoint[] {
  const out: CandlestickPoint[] = [];
  candles.forEach((bar, i) => {
    const close = (bar.open + bar.high + bar.low + bar.close) / 4;
    const open = i === 0 ? (bar.open + bar.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({
      timestamp: bar.timestamp,
      open,
      high: Math.max(bar.high, open, close),
      low: Math.min(bar.low, open, close),
      close,
      volume: bar.volume,
    });
  });
  return out;
}

/** TradingView's default box size for Renko and reversal for Kagi: ATR(14) at the last bar, else 0.5% of price. */
export function atrBoxSize(candles: CandlestickPoint[]): number {
  const last = atr(candles, 14).at(-1);
  const fallback = (candles.at(-1)?.close ?? 0) * 0.005;
  const size = last ?? fallback;
  return size > 0 ? Math.round(size * 100) / 100 : 1;
}

/** Several boxes can form in one candle - nudge each by a second so the chart's times stay strictly ascending. */
function nudged(timestamp: string, k: number): string {
  return new Date(new Date(timestamp).getTime() + k * 1000).toISOString();
}

/**
 * Traditional (close-based) Renko: a new box each time the close travels a
 * full box beyond the last box, or two boxes the other way to reverse.
 */
export function renko(candles: CandlestickPoint[], box: number): CandlestickPoint[] {
  if (candles.length === 0 || !(box > 0)) return [];
  const bricks: CandlestickPoint[] = [];
  let ref = candles[0].close;
  for (const bar of candles.slice(1)) {
    let k = 0;
    const add = (open: number, close: number) =>
      bricks.push({ timestamp: nudged(bar.timestamp, k++), open, close, high: Math.max(open, close), low: Math.min(open, close) });
    const last = bricks.at(-1);
    if (!last) {
      while (bar.close >= ref + box) add(ref, (ref += box));
      while (bar.close <= ref - box) add(ref, (ref -= box));
      continue;
    }
    const rising = last.close > last.open;
    let top = Math.max(last.open, last.close);
    let bottom = Math.min(last.open, last.close);
    if (rising) {
      while (bar.close >= top + box) add(top, (top += box));
      if (k === 0 && bar.close <= bottom - box) {
        while (bar.close <= bottom - box) add(bottom, (bottom -= box));
      }
    } else {
      while (bar.close <= bottom - box) add(bottom, (bottom -= box));
      if (k === 0 && bar.close >= top + box) {
        while (bar.close >= top + box) add(top, (top += box));
      }
    }
  }
  return bricks;
}

/**
 * Three-line break: a new line in the same direction whenever the close
 * goes past the last line; a reversal only when it breaks the extreme of
 * the last `count` lines.
 */
export function lineBreak(candles: CandlestickPoint[], count = 3): CandlestickPoint[] {
  const lines: CandlestickPoint[] = [];
  const first = candles[0];
  if (!first) return lines;
  let start = first.close;
  for (const bar of candles.slice(1)) {
    const c = bar.close;
    const add = (open: number) => lines.push({ timestamp: bar.timestamp, open, close: c, high: Math.max(open, c), low: Math.min(open, c) });
    const last = lines.at(-1);
    if (!last) {
      if (c !== start) add(start);
      continue;
    }
    const recent = lines.slice(-count);
    const rising = last.close > last.open;
    if (rising) {
      if (c > last.close) add(last.close);
      else if (c < Math.min(...recent.map((l) => l.low))) add(last.open);
    } else {
      if (c < last.close) add(last.close);
      else if (c > Math.max(...recent.map((l) => l.high))) add(last.open);
    }
    start = c;
  }
  return lines;
}

/**
 * Kagi: the line keeps extending while price moves its way, and turns into
 * a new column on a reversal of at least `reversal`. It goes yang once it
 * rises past the previous shoulder (the top of the last up column) and yin
 * once it falls past the previous waist (the bottom of the last down one).
 */
export function kagi(candles: CandlestickPoint[], reversal: number): ChartBar[] {
  const first = candles[0];
  if (!first || !(reversal > 0)) return [];
  const points: ChartBar[] = [];
  const point = (bar: CandlestickPoint, price: number): ChartBar => ({ timestamp: bar.timestamp, open: price, high: price, low: price, close: price });
  const setPrice = (p: ChartBar, price: number) => Object.assign(p, { open: price, high: price, low: price, close: price });
  let dir = 0;
  let cur = first.close;
  let shoulder: number | null = null;
  let waist: number | null = null;
  let trend: "yang" | "yin" = "yang";

  for (const bar of candles.slice(1)) {
    const c = bar.close;
    if (dir === 0) {
      if (Math.abs(c - cur) < reversal) continue;
      dir = c > cur ? 1 : -1;
      trend = dir === 1 ? "yang" : "yin";
      points.push(point(first, cur), point(bar, c));
      cur = c;
    } else if (dir === 1) {
      if (c > cur) {
        cur = c;
        setPrice(points[points.length - 1], c);
      } else if (cur - c >= reversal) {
        shoulder = cur;
        dir = -1;
        cur = c;
        points.push(point(bar, c));
      }
    } else if (c < cur) {
      cur = c;
      setPrice(points[points.length - 1], c);
    } else if (c - cur >= reversal) {
      waist = cur;
      dir = 1;
      cur = c;
      points.push(point(bar, c));
    }
    if (dir === 1 && shoulder !== null && cur > shoulder) trend = "yang";
    if (dir === -1 && waist !== null && cur < waist) trend = "yin";
    if (points.length > 0) points[points.length - 1].trend = trend;
  }
  if (points.length > 1) points[0].trend = points[1].trend;
  return points;
}

/** The bars a chart type actually draws. Time-based types keep one bar per candle, index for index. */
export function toDisplayBars(candles: CandlestickPoint[], type: ChartType): ChartBar[] {
  switch (type) {
    case "heikinAshi":
      return heikinAshi(candles);
    case "renko":
      return renko(candles, atrBoxSize(candles));
    case "lineBreak":
      return lineBreak(candles);
    case "kagi":
      return kagi(candles, atrBoxSize(candles));
    default:
      return candles;
  }
}
