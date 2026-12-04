import type { MultiTimeframeDto, SetupTimeframeDto, TimeframeAnalysisDto, TimeframeDecisionDto, TimeframeId, TimeframeRole } from "../api/types";

/**
 * Wording for the multi-timeframe recommendation (backend
 * timeframeAnalysis.ts): what each timeframe says, why the verdict is what
 * it is, and how far to trust the data behind it. Pure - the card and the
 * radar row both read from here.
 */

export const ROLE_LABEL: Record<TimeframeRole, string> = { primary: "Trend", confirmation: "Confirmation", entry: "Entry timing" };

export const VERDICT_LABEL: Record<TimeframeDecisionDto["verdict"], string> = { BUY: "BUY", WATCH: "WATCH", AVOID: "AVOID" };

const TREND_WORD = { UP: "Up", DOWN: "Down", SIDEWAYS: "Sideways" } as const;
const STATUS_WORD: Record<TimeframeAnalysisDto["quality"]["status"], string> = {
  OK: "fresh",
  DEGRADED: "some candles missing",
  STALE: "candles behind",
  GAPS: "too many missing candles",
  INSUFFICIENT: "not enough history",
  MISSING: "no candles yet",
  UNAVAILABLE: "can't be built",
};

/** "Up · strong", "Sideways", or why it wasn't read ("Not read - candles behind"). */
export function trendText(tf: Pick<TimeframeAnalysisDto, "trend" | "strength"> & { status: TimeframeAnalysisDto["quality"]["status"] }): string {
  if (tf.status !== "OK" && tf.status !== "DEGRADED") return `Not read - ${STATUS_WORD[tf.status]}`;
  if (!tf.trend) return "No read";
  return tf.trend === "SIDEWAYS" || !tf.strength ? TREND_WORD[tf.trend] : `${TREND_WORD[tf.trend]} · ${tf.strength.toLowerCase()}`;
}

export const dataStatusText = (status: TimeframeAnalysisDto["quality"]["status"]) => STATUS_WORD[status];

const STRUCTURE_WORD: Record<NonNullable<TimeframeAnalysisDto["structure"]>, string> = {
  BREAKOUT_UP: "broke above its range",
  BREAKDOWN: "broke below its range",
  FAILED_BREAKOUT_UP: "breakout failed",
  FAILED_BREAKDOWN: "breakdown failed",
  PULLBACK_UP: "pullback in an uptrend",
  PULLBACK_DOWN: "bounce in a downtrend",
  TRENDING: "trending",
  RANGE: "in its range",
};
export const structureText = (structure: TimeframeAnalysisDto["structure"]) => (structure ? STRUCTURE_WORD[structure] : null);

/** "MACD BUY · held 3 closed bars", "No MACD signal yet", plus a forming flip. */
export function entryText(tf: TimeframeAnalysisDto): string {
  const signal = tf.signal;
  if (!signal) return trendText({ ...tf, status: tf.quality.status });
  const forming = signal.forming ? ` · ${signal.forming} forming (counts once the bar closes)` : "";
  if (!signal.side) return `No ${signal.strategyLabel} signal yet${forming}`;
  const held = signal.heldBars ?? 0;
  return `${signal.strategyLabel} ${signal.side} · held ${held} closed bar${held === 1 ? "" : "s"}${forming}`;
}

const INTRADAY = new Set<TimeframeId>(["1minute", "3minute", "5minute", "15minute", "30minute", "1hour", "4hour"]);

/** When the last confirmed candle started: "27 Oct 13:15", "27 Oct", "wk of 20 Oct", "Oct 2026". */
export function candleTime(timeframe: TimeframeId, iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  const day = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });
  if (INTRADAY.has(timeframe)) return `${day} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}`;
  if (timeframe === "week") return `wk of ${day}`;
  if (timeframe === "month") return date.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  return day;
}

/** What kind of "not now" this is - a timing wait is not a change of view, and AVOID is not a forecast. */
export function restrictionText(decision: TimeframeDecisionDto): string | null {
  switch (decision.restriction) {
    case "TEMPORARY":
      return "A timing wait - the trend view for your horizon is intact.";
    case "BIAS":
      return "Your horizon's trend points the other way. This is not a prediction of where price goes next.";
    case "HARD":
      return decision.gate === "DATA" ? "The data can't support a call right now - nothing is guessed in its place." : "The setup is broken until price recovers the level below.";
    default:
      return null;
  }
}

const ORDER: TimeframeId[] = ["1minute", "5minute", "15minute", "1hour", "4hour", "day", "week", "month"];
const SHORT: Record<string, string> = { "1minute": "1m", "5minute": "5m", "15minute": "15m", "1hour": "1h", "4hour": "4h", day: "1D", week: "1W", month: "1M" };

/** "1h: not used for a Long-Term Investor's trend" - the faster timeframe just below the entry one. Null for a scalper. */
export function unusedTimeframeNote(read: Pick<MultiTimeframeDto, "profile" | "traderLabel">): string | null {
  const index = ORDER.indexOf(read.profile.entry);
  if (index <= 0) return null;
  return `${SHORT[ORDER[index - 1]]} and faster: not used for a ${read.traderLabel}'s trend or entry - too short for this horizon.`;
}

/**
 * The radar row's one line for a setup, e.g. "WATCH for your Swing Trader (4h/1D/1h): Trend fits, entry not
 * confirmed...". Null without a decision (not personalized, or a setup with no direction).
 */
export function setupDecisionText(mtf: SetupTimeframeDto | undefined, traderLabel: (type: SetupTimeframeDto["traderType"]) => string): { text: string; tone: "good" | "bad" | "muted"; title: string } | null {
  const decision = mtf?.decision;
  if (!mtf || !decision) return null;
  const frames = mtf.timeframes.map((tf) => tf.label).join("/");
  const tone = decision.verdict === "BUY" ? "good" : decision.verdict === "AVOID" ? "bad" : "muted";
  const title = [
    `${traderLabel(mtf.traderType)} · ${mtf.horizon}`,
    ...mtf.timeframes.map((tf) => `${ROLE_LABEL[tf.role]} ${tf.label}: ${trendText(tf)}`),
    `Score ${decision.score}/100 - ranks timeframe agreement, not a probability`,
    ...(decision.confirmWhen.length ? [`Confirms: ${decision.confirmWhen.join("; ")}`] : []),
  ].join("\n");
  return { text: `${VERDICT_LABEL[decision.verdict]} for your timeframes (${frames}): ${decision.summary}`, tone, title };
}
