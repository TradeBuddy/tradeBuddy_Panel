/**
 * Chart drawings - TradingView's line tools - as plain data plus the pure geometry behind them: mapping a
 * drawing's (time, price) anchors to bar positions (also past the last bar, where TradingView lets you draw
 * into the future), hit-testing, and the Fibonacci levels. No React and no chart here, so it's unit-tested.
 */

export type DrawingTool = "trendLine" | "ray" | "extendedLine" | "horizontalLine" | "horizontalRay" | "verticalLine" | "rectangle" | "fibRetracement" | "measure" | "text";

/** An anchor: chart time (seconds, the chart's own local-shifted scale) and price. */
export interface Anchor {
  time: number;
  price: number;
}

export interface Drawing {
  id: string;
  tool: DrawingTool;
  points: Anchor[];
  color: string;
  text?: string;
}

export const TOOL_POINTS: Record<DrawingTool, 1 | 2> = {
  trendLine: 2, ray: 2, extendedLine: 2, horizontalLine: 1, horizontalRay: 1, verticalLine: 1, rectangle: 2, fibRetracement: 2, measure: 2, text: 1,
};

export const TOOL_LABEL: Record<DrawingTool, string> = {
  trendLine: "Trend line", ray: "Ray", extendedLine: "Extended line", horizontalLine: "Horizontal line", horizontalRay: "Horizontal ray",
  verticalLine: "Vertical line", rectangle: "Rectangle", fibRetracement: "Fib retracement", measure: "Price range / measure", text: "Text",
};

/** TradingView's default Fibonacci retracement levels and their colors. */
export const FIB_LEVELS: Array<{ level: number; color: string }> = [
  { level: 0, color: "#787b86" },
  { level: 0.236, color: "#f23645" },
  { level: 0.382, color: "#ff9800" },
  { level: 0.5, color: "#4caf50" },
  { level: 0.618, color: "#089981" },
  { level: 0.786, color: "#00bcd4" },
  { level: 1, color: "#787b86" },
];

/** Price at each Fibonacci level, measured back from the second anchor (TradingView: 0 at the end, 1 at the start). */
export function fibPrices(a: Anchor, b: Anchor): Array<{ level: number; price: number; color: string }> {
  return FIB_LEVELS.map(({ level, color }) => ({ level, color, price: b.price + (a.price - b.price) * level }));
}

/**
 * Bar positions for times on the chart: an exact bar, between two bars (a timeframe switch), or before the first
 * / after the last bar, extrapolated at the chart's own bar spacing.
 */
export function timeToLogical(time: number, times: number[]): number | null {
  const n = times.length;
  if (n === 0) return null;
  if (n === 1) return time === times[0] ? 0 : null;
  const step = barStep(times);
  if (time <= times[0]) return (time - times[0]) / step;
  if (time >= times[n - 1]) return n - 1 + (time - times[n - 1]) / step;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= time) lo = mid;
    else hi = mid;
  }
  return lo + (time - times[lo]) / (times[hi] - times[lo]);
}

/** The inverse: a bar position (fractional allowed, also past either end) back to a time. */
export function logicalToTime(logical: number, times: number[]): number | null {
  const n = times.length;
  if (n === 0) return null;
  if (n === 1) return times[0];
  const step = barStep(times);
  if (logical <= 0) return times[0] + logical * step;
  if (logical >= n - 1) return times[n - 1] + (logical - (n - 1)) * step;
  const lo = Math.floor(logical);
  return times[lo] + (logical - lo) * (times[lo + 1] - times[lo]);
}

/** The usual gap between bars - the median of the latest ones, so a weekend or holiday gap doesn't skew it. */
function barStep(times: number[]): number {
  const recent = times.slice(-21);
  const gaps = recent.slice(1).map((time, i) => time - recent[i]).filter((gap) => gap > 0).sort((a, b) => a - b);
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : 60;
}

export interface Point {
  x: number;
  y: number;
}

/** Distance from p to the segment a-b; `extendA` / `extendB` treat that end as running on forever (ray, extended line). */
export function distanceToLine(p: Point, a: Point, b: Point, extendA = false, extendB = false): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  if (length === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length;
  if (!extendA) t = Math.max(t, 0);
  if (!extendB) t = Math.min(t, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Where the line through a and b leaves a box of `width` x `height` past b (a ray) - the far end to draw to. */
export function extendToEdge(a: Point, b: Point, width: number, height: number): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return b;
  const ts = [dx > 0 ? (width - a.x) / dx : dx < 0 ? -a.x / dx : Infinity, dy > 0 ? (height - a.y) / dy : dy < 0 ? -a.y / dy : Infinity];
  const t = Math.max(1, Math.min(...ts.filter((value) => value > 0)));
  return Number.isFinite(t) ? { x: a.x + t * dx, y: a.y + t * dy } : b;
}

/** How far (px) the pointer is from a drawing, given its anchors already on screen; Infinity when off it. */
export function hitDistance(tool: DrawingTool, pts: Point[], p: Point, width: number): number {
  const [a, b] = pts;
  switch (tool) {
    case "trendLine":
      return distanceToLine(p, a, b);
    case "ray":
      return distanceToLine(p, a, b, false, true);
    case "extendedLine":
      return distanceToLine(p, a, b, true, true);
    case "horizontalLine":
      return Math.abs(p.y - a.y);
    case "horizontalRay":
      return p.x >= a.x - 4 ? Math.abs(p.y - a.y) : Infinity;
    case "verticalLine":
      return Math.abs(p.x - a.x);
    case "text":
      return p.x >= a.x - 4 && p.x <= a.x + 160 && p.y >= a.y - 16 && p.y <= a.y + 4 ? 0 : Infinity;
    case "rectangle":
    case "measure":
    case "fibRetracement": {
      const [left, right] = [Math.min(a.x, b.x), tool === "fibRetracement" ? Math.max(a.x, b.x, width) : Math.max(a.x, b.x)];
      const [top, bottom] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
      const inside = p.x >= left - 4 && p.x <= right + 4 && p.y >= top - 4 && p.y <= bottom + 4;
      return inside ? (tool === "rectangle" ? Math.min(Math.abs(p.x - left), Math.abs(p.x - right), Math.abs(p.y - top), Math.abs(p.y - bottom), 3) : 0) : Infinity;
    }
  }
}

/** "+42.50 (+1.46%) · 12 bars" - what the measure tool says between its two anchors. */
export function measureText(a: Anchor, b: Anchor, bars: number | null): string {
  const change = b.price - a.price;
  const pct = a.price !== 0 ? (change / a.price) * 100 : 0;
  const sign = change >= 0 ? "+" : "";
  return `${sign}${change.toFixed(2)} (${sign}${pct.toFixed(2)}%)${bars !== null ? ` · ${Math.abs(Math.round(bars))} bars` : ""}`;
}

/** Saved drawings read back defensively - anything malformed is dropped rather than drawn wrong. */
export function parseDrawings(raw: string | null): Drawing[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.flatMap((item): Drawing[] => {
      const tool = item?.tool as DrawingTool;
      if (!(tool in TOOL_POINTS) || !Array.isArray(item.points) || item.points.length !== TOOL_POINTS[tool]) return [];
      const points = item.points.map((point: Anchor) => ({ time: Number(point?.time), price: Number(point?.price) }));
      if (points.some((point: Anchor) => !Number.isFinite(point.time) || !Number.isFinite(point.price))) return [];
      return [{ id: String(item.id ?? Math.random()), tool, points, color: typeof item.color === "string" ? item.color : "#2962ff", ...(typeof item.text === "string" ? { text: item.text.slice(0, 200) } : {}) }];
    });
  } catch {
    return [];
  }
}
