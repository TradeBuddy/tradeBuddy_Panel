export interface Timeframe {
  label: string;
  interval: string;
  days: number;
  intervalMs: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/**
 * Groww/Upstox-style chart timeframe tabs. `days` bounds how much history
 * each view requests. The buy/sell strategies (Supertrend, RSI, MACD) are
 * recursive - their first ~45 bars depend on where the history starts, and
 * only after that do they agree with TradingView, which computes from
 * years back. So each view asks for enough bars that this warm-up lands in
 * an earlier session, not today's: the backend's 10-day cap for minute
 * bars (2 days of 1-minute), and its longer per-interval caps for hourly
 * (30d), daily (1y) and weekly (2y) bars. `intervalMs` is the bucket
 * width, used to tell whether the last candle the backend returned is
 * actually still the currently-forming bar (safe to melt the live tick
 * into) or has gone stale (the backend's candle aggregation has fallen
 * behind) - see withLiveBar.
 */
export const TIMEFRAMES: Timeframe[] = [
  { label: "1m", interval: "1minute", days: 2, intervalMs: MINUTE },
  { label: "5m", interval: "5minute", days: 10, intervalMs: 5 * MINUTE },
  { label: "15m", interval: "15minute", days: 10, intervalMs: 15 * MINUTE },
  { label: "30m", interval: "30minute", days: 10, intervalMs: 30 * MINUTE },
  { label: "1h", interval: "1hour", days: 30, intervalMs: 60 * MINUTE },
  { label: "1D", interval: "day", days: 365, intervalMs: DAY },
  { label: "1W", interval: "week", days: 730, intervalMs: 7 * DAY },
];

export const DEFAULT_TIMEFRAME = TIMEFRAMES.find((tf) => tf.interval === "day") as Timeframe;

export function timeframeFor(interval: string | null | undefined): Timeframe | null {
  return TIMEFRAMES.find((tf) => tf.interval === interval) ?? null;
}
