import type { CandlestickPoint } from "./candles";
import { atr, ema, rma, rsi, sma, supertrend, type IndicatorLine } from "./strategies";

/**
 * TradingView's built-in indicators, with the same default inputs, colors
 * and formulas as their Pine scripts (`ta.*` warm-up included, via the
 * shared helpers in strategies.ts) - so a study here reads the same value
 * on the same bar as on TradingView. Pure: the chart only draws the lines.
 */

type Series = Array<number | null>;

export type IndicatorId =
  | "sma" | "ema" | "wma" | "vwap" | "bb" | "keltner" | "donchian" | "supertrend" | "psar"
  | "rsi" | "macd" | "stoch" | "atr" | "dmi" | "cci" | "willr" | "obv" | "mfi" | "roc" | "mom";

export type IndicatorGroup = "Moving averages" | "Bands & channels" | "Trend" | "Momentum" | "Volatility" | "Volume";

export interface IndicatorParam {
  key: string;
  label: string;
  default: number;
  min: number;
  max: number;
  step: number;
}

export interface IndicatorOutput {
  lines: IndicatorLine[];
  /** Shaded band between two lines on the price pane (Bollinger, Keltner, Donchian). */
  fill?: { from: Series; to: Series; color: string };
}

export interface IndicatorDefinition {
  id: IndicatorId;
  label: string;
  /** Legend prefix, e.g. "BB". */
  short: string;
  group: IndicatorGroup;
  /** Drawn over the price, or in a pane of its own below it. */
  overlay: boolean;
  params: IndicatorParam[];
  /** Horizontal guide levels in its pane (RSI 70/30...). */
  levels?: number[];
  /** Built from traded volume - indices have none, so it stays empty there. */
  needsVolume?: boolean;
  /** Single-line overlays take the study's own color (so two EMAs differ); the rest use TradingView's. */
  colorable?: boolean;
  compute: (candles: CandlestickPoint[], params: Record<string, number>, color: string) => IndicatorOutput;
}

const BLUE = "#2962ff";
const ORANGE = "#ff6d00";
const PURPLE = "#7e57c2";
const RED = "#f23645";
const GREEN = "#089981";
const PINK = "#f50057";
const BAND_FILL = "rgba(33, 150, 243, 0.06)";

/** Colors handed to each new colorable study in turn, like TradingView's. */
export const STUDY_PALETTE = [BLUE, ORANGE, "#e91e63", "#00897b", PURPLE, "#fbc02d", "#795548", "#00bcd4"];

// ---- Pine `ta.*` helpers not already in strategies.ts --------------------------

const closes = (candles: CandlestickPoint[]) => candles.map((c) => c.close);
const hlc3 = (candles: CandlestickPoint[]) => candles.map((c) => (c.high + c.low + c.close) / 3);

function window(src: Series, length: number, i: number): number[] | null {
  if (i + 1 < length) return null;
  const out: number[] = [];
  for (let j = i - length + 1; j <= i; j++) {
    const value = src[j];
    if (value === null) return null;
    out.push(value);
  }
  return out;
}

export function wma(src: Series, length: number): Series {
  const norm = (length * (length + 1)) / 2;
  return src.map((_, i) => {
    const values = window(src, length, i);
    return values ? values.reduce((sum, value, k) => sum + value * (k + 1), 0) / norm : null;
  });
}

/** `ta.stdev` - population (biased) standard deviation, as Pine computes it. */
export function stdev(src: Series, length: number): Series {
  return src.map((_, i) => {
    const values = window(src, length, i);
    if (!values) return null;
    const mean = values.reduce((sum, value) => sum + value, 0) / length;
    return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / length);
  });
}

/** `ta.dev` - mean absolute deviation. */
function meanDeviation(src: Series, length: number): Series {
  return src.map((_, i) => {
    const values = window(src, length, i);
    if (!values) return null;
    const mean = values.reduce((sum, value) => sum + value, 0) / length;
    return values.reduce((sum, value) => sum + Math.abs(value - mean), 0) / length;
  });
}

const highest = (src: number[], length: number): Series => src.map((_, i) => (i + 1 < length ? null : Math.max(...src.slice(i - length + 1, i + 1))));
const lowest = (src: number[], length: number): Series => src.map((_, i) => (i + 1 < length ? null : Math.min(...src.slice(i - length + 1, i + 1))));
const change = (src: number[], length = 1): Series => src.map((value, i) => (i < length ? null : value - src[i - length]));
const combine = (a: Series, b: Series, fn: (x: number, y: number) => number | null): Series => a.map((x, i) => (x === null || b[i] === null ? null : fn(x, b[i] as number)));
const sum = (src: Series, length: number): Series => src.map((_, i) => window(src, length, i)?.reduce((total, value) => total + value, 0) ?? null);

function trueRange(candles: CandlestickPoint[]): number[] {
  return candles.map((bar, i) => (i === 0 ? bar.high - bar.low : Math.max(bar.high - bar.low, Math.abs(bar.high - candles[i - 1].close), Math.abs(bar.low - candles[i - 1].close))));
}

/** `ta.sar(start, inc, max)` - a line-for-line port of the reference implementation in Pine's manual. */
export function parabolicSar(candles: CandlestickPoint[], start: number, increment: number, maximum: number): Series {
  let result = NaN;
  let maxMin = NaN;
  let acceleration = start;
  let isBelow = false;
  return candles.map((bar, i) => {
    if (i === 0) return null;
    let isFirstTrendBar = false;
    if (i === 1) {
      isBelow = bar.close > candles[0].close;
      maxMin = isBelow ? bar.high : bar.low;
      result = isBelow ? candles[0].low : candles[0].high;
      isFirstTrendBar = true;
      acceleration = start;
    }
    result = result + acceleration * (maxMin - result);
    if (isBelow && result > bar.low) {
      isFirstTrendBar = true;
      isBelow = false;
      result = Math.max(bar.high, maxMin);
      maxMin = bar.low;
      acceleration = start;
    } else if (!isBelow && result < bar.high) {
      isFirstTrendBar = true;
      isBelow = true;
      result = Math.min(bar.low, maxMin);
      maxMin = bar.high;
      acceleration = start;
    }
    if (!isFirstTrendBar) {
      if (isBelow && bar.high > maxMin) {
        maxMin = bar.high;
        acceleration = Math.min(acceleration + increment, maximum);
      } else if (!isBelow && bar.low < maxMin) {
        maxMin = bar.low;
        acceleration = Math.min(acceleration + increment, maximum);
      }
    }
    if (isBelow) {
      result = Math.min(result, candles[i - 1].low);
      if (i > 1) result = Math.min(result, candles[i - 2].low);
    } else {
      result = Math.max(result, candles[i - 1].high);
      if (i > 1) result = Math.max(result, candles[i - 2].high);
    }
    return result;
  });
}

/** Session VWAP, re-anchored at each IST trading day (TradingView's default "Session" anchor). */
export function sessionVwap(candles: CandlestickPoint[]): Series {
  let day = "";
  let pv = 0;
  let volume = 0;
  return candles.map((bar) => {
    const key = new Date(Date.parse(bar.timestamp) + 330 * 60_000).toISOString().slice(0, 10);
    if (key !== day) {
      day = key;
      pv = 0;
      volume = 0;
    }
    const v = bar.volume ?? 0;
    pv += ((bar.high + bar.low + bar.close) / 3) * v;
    volume += v;
    return volume > 0 ? pv / volume : null;
  });
}

const line = (key: string, label: string, color: string, values: Series, pane: 0 | 1, extra: Partial<IndicatorLine> = {}): IndicatorLine => ({ key, label, color, values, pane, kind: "line", ...extra });
const p = (key: string, label: string, value: number, min = 1, max = 500, step = 1): IndicatorParam => ({ key, label, default: value, min, max, step });

export const INDICATORS: IndicatorDefinition[] = [
  // --- Moving averages ---
  { id: "sma", label: "Moving Average Simple", short: "SMA", group: "Moving averages", overlay: true, colorable: true, params: [p("length", "Length", 9)], compute: (c, { length }, color) => ({ lines: [line("sma", "SMA", color, sma(closes(c), length), 0)] }) },
  { id: "ema", label: "Moving Average Exponential", short: "EMA", group: "Moving averages", overlay: true, colorable: true, params: [p("length", "Length", 9)], compute: (c, { length }, color) => ({ lines: [line("ema", "EMA", color, ema(closes(c), length), 0)] }) },
  { id: "wma", label: "Moving Average Weighted", short: "WMA", group: "Moving averages", overlay: true, colorable: true, params: [p("length", "Length", 9)], compute: (c, { length }, color) => ({ lines: [line("wma", "WMA", color, wma(closes(c), length), 0)] }) },
  { id: "vwap", label: "VWAP (session)", short: "VWAP", group: "Moving averages", overlay: true, colorable: true, needsVolume: true, params: [], compute: (c, _, color) => ({ lines: [line("vwap", "VWAP", color, sessionVwap(c), 0)] }) },

  // --- Bands & channels ---
  {
    id: "bb", label: "Bollinger Bands", short: "BB", group: "Bands & channels", overlay: true,
    params: [p("length", "Length", 20), p("mult", "StdDev", 2, 0.1, 10, 0.1)],
    compute: (c, { length, mult }) => {
      const basis = sma(closes(c), length);
      const dev = stdev(closes(c), length);
      const upper = combine(basis, dev, (b, d) => b + mult * d);
      const lower = combine(basis, dev, (b, d) => b - mult * d);
      return { lines: [line("basis", "Basis", ORANGE, basis, 0), line("upper", "Upper", BLUE, upper, 0), line("lower", "Lower", BLUE, lower, 0)], fill: { from: upper, to: lower, color: BAND_FILL } };
    },
  },
  {
    id: "keltner", label: "Keltner Channels", short: "KC", group: "Bands & channels", overlay: true,
    params: [p("length", "Length", 20), p("mult", "Multiplier", 2, 0.1, 10, 0.1), p("atrLength", "ATR length", 10)],
    compute: (c, { length, mult, atrLength }) => {
      const basis = ema(closes(c), length);
      const range = atr(c, atrLength);
      const upper = combine(basis, range, (b, r) => b + mult * r);
      const lower = combine(basis, range, (b, r) => b - mult * r);
      return { lines: [line("upper", "Upper", BLUE, upper, 0), line("basis", "Basis", BLUE, basis, 0), line("lower", "Lower", BLUE, lower, 0)], fill: { from: upper, to: lower, color: BAND_FILL } };
    },
  },
  {
    id: "donchian", label: "Donchian Channels", short: "DC", group: "Bands & channels", overlay: true,
    params: [p("length", "Length", 20)],
    compute: (c, { length }) => {
      const upper = highest(c.map((b) => b.high), length);
      const lower = lowest(c.map((b) => b.low), length);
      const basis = combine(upper, lower, (u, l) => (u + l) / 2);
      return { lines: [line("upper", "Upper", BLUE, upper, 0), line("basis", "Basis", ORANGE, basis, 0), line("lower", "Lower", BLUE, lower, 0)], fill: { from: upper, to: lower, color: BAND_FILL } };
    },
  },

  // --- Trend ---
  {
    id: "supertrend", label: "Supertrend", short: "Supertrend", group: "Trend", overlay: true,
    params: [p("atrPeriod", "ATR length", 10), p("factor", "Factor", 3, 0.1, 20, 0.1)],
    compute: (c, { atrPeriod, factor }) => {
      const { value, direction } = supertrend(c, factor, atrPeriod);
      return { lines: [line("st", "Supertrend", GREEN, value, 0, { pointColors: direction.map((dir) => (dir === -1 ? GREEN : RED)) })] };
    },
  },
  {
    id: "psar", label: "Parabolic SAR", short: "SAR", group: "Trend", overlay: true,
    params: [p("start", "Start", 0.02, 0.001, 1, 0.001), p("increment", "Increment", 0.02, 0.001, 1, 0.001), p("maximum", "Max value", 0.2, 0.01, 1, 0.01)],
    compute: (c, { start, increment, maximum }) => ({ lines: [line("sar", "SAR", BLUE, parabolicSar(c, start, increment, maximum), 0, { style: "dots" })] }),
  },
  {
    id: "dmi", label: "Directional Movement Index", short: "DMI", group: "Trend", overlay: false,
    params: [p("diLength", "DI length", 14), p("adxSmoothing", "ADX smoothing", 14)],
    compute: (c, { diLength, adxSmoothing }) => {
      const high = c.map((b) => b.high);
      const low = c.map((b) => b.low);
      const up = change(high);
      const down = change(low).map((value) => (value === null ? null : -value));
      const plusDm = up.map((u, i) => (u === null || down[i] === null ? null : u > (down[i] as number) && u > 0 ? u : 0));
      const minusDm = down.map((d, i) => (d === null || up[i] === null ? null : d > (up[i] as number) && d > 0 ? d : 0));
      const trur = rma(trueRange(c), diLength);
      const plus = combine(rma(plusDm, diLength), trur, (dm, tr) => (tr === 0 ? null : (100 * dm) / tr));
      const minus = combine(rma(minusDm, diLength), trur, (dm, tr) => (tr === 0 ? null : (100 * dm) / tr));
      const adx = rma(combine(plus, minus, (pl, mi) => Math.abs(pl - mi) / (pl + mi === 0 ? 1 : pl + mi)), adxSmoothing).map((value) => (value === null ? null : 100 * value));
      return { lines: [line("adx", "ADX", PINK, adx, 1), line("plus", "+DI", BLUE, plus, 1), line("minus", "-DI", ORANGE, minus, 1)] };
    },
  },

  // --- Momentum ---
  { id: "rsi", label: "Relative Strength Index", short: "RSI", group: "Momentum", overlay: false, levels: [70, 30], params: [p("length", "Length", 14)], compute: (c, { length }) => ({ lines: [line("rsi", "RSI", PURPLE, rsi(closes(c), length), 1)] }) },
  {
    id: "macd", label: "MACD", short: "MACD", group: "Momentum", overlay: false, levels: [0],
    params: [p("fast", "Fast length", 12), p("slow", "Slow length", 26), p("signal", "Signal smoothing", 9)],
    compute: (c, { fast, slow, signal }) => {
      const macd = combine(ema(closes(c), fast), ema(closes(c), slow), (f, s) => f - s);
      const sig = ema(macd, signal);
      const hist = combine(macd, sig, (m, s) => m - s);
      // TradingView's four-tone histogram: brighter while growing, paler while shrinking.
      const tones = hist.map((h, i) => {
        const prev = hist[i - 1];
        if (h === null) return "transparent";
        return h >= 0 ? (prev != null && prev > h ? "#b2dfdb" : "#26a69a") : prev != null && prev < h ? "#ffcdd2" : "#ff5252";
      });
      return { lines: [line("hist", "Histogram", "#26a69a", hist, 1, { kind: "histogram", pointColors: tones }), line("macd", "MACD", BLUE, macd, 1), line("signal", "Signal", ORANGE, sig, 1)] };
    },
  },
  {
    id: "stoch", label: "Stochastic", short: "Stoch", group: "Momentum", overlay: false, levels: [80, 20],
    params: [p("kLength", "%K length", 14), p("kSmoothing", "%K smoothing", 1), p("dSmoothing", "%D smoothing", 3)],
    compute: (c, { kLength, kSmoothing, dSmoothing }) => {
      const hh = highest(c.map((b) => b.high), kLength);
      const ll = lowest(c.map((b) => b.low), kLength);
      const raw = c.map((bar, i) => (hh[i] === null || ll[i] === null || hh[i] === ll[i] ? null : (100 * (bar.close - (ll[i] as number))) / ((hh[i] as number) - (ll[i] as number))));
      const k = sma(raw, kSmoothing);
      return { lines: [line("k", "%K", BLUE, k, 1), line("d", "%D", ORANGE, sma(k, dSmoothing), 1)] };
    },
  },
  {
    id: "cci", label: "Commodity Channel Index", short: "CCI", group: "Momentum", overlay: false, levels: [100, -100],
    params: [p("length", "Length", 20)],
    compute: (c, { length }) => {
      const src = hlc3(c);
      const basis = sma(src, length);
      const dev = meanDeviation(src, length);
      return { lines: [line("cci", "CCI", BLUE, src.map((value, i) => (basis[i] === null || !dev[i] ? null : (value - (basis[i] as number)) / (0.015 * (dev[i] as number)))), 1)] };
    },
  },
  {
    id: "willr", label: "Williams %R", short: "%R", group: "Momentum", overlay: false, levels: [-20, -80],
    params: [p("length", "Length", 14)],
    compute: (c, { length }) => {
      const hh = highest(c.map((b) => b.high), length);
      const ll = lowest(c.map((b) => b.low), length);
      return { lines: [line("r", "%R", PURPLE, c.map((bar, i) => (hh[i] === null || ll[i] === null || hh[i] === ll[i] ? null : (100 * (bar.close - (hh[i] as number))) / ((hh[i] as number) - (ll[i] as number)))), 1)] };
    },
  },
  { id: "roc", label: "Rate Of Change", short: "ROC", group: "Momentum", overlay: false, levels: [0], params: [p("length", "Length", 9)], compute: (c, { length }) => ({ lines: [line("roc", "ROC", BLUE, closes(c).map((value, i) => (i < length || c[i - length].close === 0 ? null : (100 * (value - c[i - length].close)) / c[i - length].close)), 1)] }) },
  { id: "mom", label: "Momentum", short: "Mom", group: "Momentum", overlay: false, levels: [0], params: [p("length", "Length", 10)], compute: (c, { length }) => ({ lines: [line("mom", "Mom", BLUE, change(closes(c), length), 1)] }) },

  // --- Volatility ---
  { id: "atr", label: "Average True Range", short: "ATR", group: "Volatility", overlay: false, params: [p("length", "Length", 14)], compute: (c, { length }) => ({ lines: [line("atr", "ATR", "#b71c1c", atr(c, length), 1)] }) },

  // --- Volume ---
  {
    id: "obv", label: "On Balance Volume", short: "OBV", group: "Volume", overlay: false, needsVolume: true, params: [],
    compute: (c) => {
      let total = 0;
      return { lines: [line("obv", "OBV", BLUE, c.map((bar, i) => (i === 0 ? (total = 0) : (total += Math.sign(bar.close - c[i - 1].close) * (bar.volume ?? 0)))), 1)] };
    },
  },
  {
    id: "mfi", label: "Money Flow Index", short: "MFI", group: "Volume", overlay: false, needsVolume: true, levels: [80, 20],
    params: [p("length", "Length", 14)],
    compute: (c, { length }) => {
      const src = hlc3(c);
      const flow = src.map((value, i) => value * (c[i].volume ?? 0));
      const up = sum(src.map((value, i) => (i === 0 ? null : value > src[i - 1] ? flow[i] : 0)), length);
      const down = sum(src.map((value, i) => (i === 0 ? null : value < src[i - 1] ? flow[i] : 0)), length);
      return { lines: [line("mfi", "MFI", PURPLE, combine(up, down, (u, d) => (u + d === 0 ? null : 100 - 100 / (1 + u / (d === 0 ? Number.EPSILON : d)))), 1)] };
    },
  },
];

export const indicatorFor = (id: string): IndicatorDefinition | undefined => INDICATORS.find((definition) => definition.id === id);

/** One indicator added to the chart: which one, its inputs, its color, and whether it's hidden. */
export interface StudyConfig {
  uid: string;
  id: IndicatorId;
  params: Record<string, number>;
  color: string;
  hidden?: boolean;
}

export const defaultParams = (definition: IndicatorDefinition): Record<string, number> => Object.fromEntries(definition.params.map((param) => [param.key, param.default]));

/** "BB 20 2" - the legend title, inputs included, as TradingView writes it. */
export function studyTitle(config: Pick<StudyConfig, "id" | "params">): string {
  const definition = indicatorFor(config.id);
  if (!definition) return config.id;
  const inputs = definition.params.map((param) => config.params[param.key] ?? param.default);
  return [definition.short, ...inputs].join(" ");
}

/** Clamps saved inputs back into range - a hand-edited or old layout can't feed the formulas nonsense. */
export function sanitizeParams(definition: IndicatorDefinition, params: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(
    definition.params.map((param) => {
      const raw = Number(params[param.key]);
      return [param.key, Number.isFinite(raw) ? Math.min(param.max, Math.max(param.min, raw)) : param.default];
    })
  );
}
