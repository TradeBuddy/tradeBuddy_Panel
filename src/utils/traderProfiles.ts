import type { TraderType } from "../api/types";
import type { StrategyId } from "./strategies";

export interface TraderProfile {
  value: TraderType;
  title: string;
  /** Typical holding period, as shown on the option card. */
  horizon: string;
  description: string;
  /** Candle interval the chart opens on and the recommendation runs over - one of InstrumentDetailPage's TIMEFRAMES. */
  interval: string;
  /** Buy/sell strategy the recommendation uses. */
  strategy: StrategyId;
}

/**
 * Trader type -> chart timeframe + buy/sell strategy. Faster styles get
 * faster candles; investors get daily/weekly candles and the slower
 * moving-average cross. The radar's per-type expiry/strategy rules live on
 * the backend (tradeBuddyBackend src/services/traderProfile.ts).
 */
export const TRADER_PROFILES: TraderProfile[] = [
  {
    value: "LONG_TERM_INVESTOR",
    title: "Long-Term Investor",
    horizon: "Months to years",
    description: "Buys stocks or ETFs to build wealth over time. Focuses on company fundamentals, growth, and long-term trends.",
    interval: "week",
    strategy: "maCross",
  },
  {
    value: "SHORT_TERM_INVESTOR",
    title: "Short-Term Investor",
    horizon: "Days to weeks",
    description: "Holds investments for a short period, targeting price movements over several days or weeks.",
    interval: "day",
    strategy: "supertrend",
  },
  {
    value: "SWING_TRADER",
    title: "Swing Trader",
    horizon: "Days to weeks",
    description: "Captures price swings using technical indicators, support/resistance, momentum, and trend analysis.",
    interval: "1hour",
    strategy: "macd",
  },
  {
    value: "INTRADAY_TRADER",
    title: "Intraday Trader",
    horizon: "Same trading day",
    description: "Opens and closes positions during the same trading session. Focuses on live prices, volume, momentum, and strict risk controls.",
    interval: "5minute",
    strategy: "supertrend",
  },
  {
    value: "SCALPER",
    title: "Scalper",
    horizon: "Seconds to minutes",
    description: "Makes frequent, very short-duration trades. Requires fast execution and careful control of transaction costs.",
    interval: "1minute",
    strategy: "supertrend",
  },
  {
    value: "OPTIONS_TRADER",
    title: "Options Trader",
    horizon: "Options strategies",
    description: "Trades calls, puts, and spreads based on market direction, volatility, expiry, and risk/reward.",
    interval: "15minute",
    strategy: "supertrend",
  },
  {
    value: "CONSERVATIVE_INVESTOR",
    title: "Conservative Investor",
    horizon: "Longer horizon",
    description: "Prioritizes capital preservation, diversification, lower volatility, and a longer investment horizon.",
    interval: "week",
    strategy: "maCross",
  },
  {
    value: "POSITIONAL_TRADER",
    title: "Positional Trader",
    horizon: "Weeks to months",
    description: "Follows larger market trends and holds positions beyond daily market fluctuations.",
    interval: "day",
    strategy: "maCross",
  },
];

export function traderProfileFor(value: TraderType | null | undefined): TraderProfile | null {
  return TRADER_PROFILES.find((profile) => profile.value === value) ?? null;
}
