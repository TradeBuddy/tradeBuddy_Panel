import { AlertTriangle, Bell, BellRing, Gauge, LineChart, ShieldCheck, Sparkles, TrendingDown } from "lucide-react";
import type { NotificationPreferences, PreferredMarket, RiskLevel, StrategyType } from "../../api/types";

export const RISK_OPTIONS: Array<{ value: RiskLevel; title: string; description: string; icon: typeof ShieldCheck }> = [
  { value: "CONSERVATIVE", title: "Conservative", description: "Prioritize capital protection and defined-risk setups.", icon: ShieldCheck },
  { value: "MODERATE", title: "Moderate", description: "Balance growth potential with controlled downside.", icon: Gauge },
  { value: "AGGRESSIVE", title: "Aggressive", description: "Favor higher-conviction ideas with greater volatility.", icon: Sparkles },
];

export const MAX_RISK_OPTIONS: Array<{ value: "LOW" | "MODERATE" | "HIGH"; title: string }> = [
  { value: "LOW", title: "Low" },
  { value: "MODERATE", title: "Moderate" },
  { value: "HIGH", title: "High" },
];

export const MARKETS: Array<{ value: PreferredMarket; title: string; description: string }> = [
  { value: "NIFTY", title: "NIFTY", description: "Benchmark index options" },
  { value: "BANKNIFTY", title: "BANK NIFTY", description: "Banking sector index" },
  { value: "FINNIFTY", title: "FINNIFTY", description: "Financial services index" },
  { value: "SENSEX", title: "SENSEX", description: "BSE benchmark index options" },
  { value: "STOCKS", title: "Stocks", description: "Individual equity options" },
];

export const NOTIFICATIONS: Array<{ value: keyof NotificationPreferences; title: string; description: string; icon: typeof Bell }> = [
  { value: "readyOpportunity", title: "Ready opportunity", description: "An opportunity meets your criteria and is ready to act on", icon: BellRing },
  { value: "statusChanged", title: "Status changed", description: "A tracked opportunity moves between emerging, watch, and ready", icon: LineChart },
  { value: "confidenceDropped", title: "Confidence dropped", description: "A tracked opportunity's score falls below your threshold", icon: TrendingDown },
  { value: "highEventRisk", title: "High event risk", description: "A high-impact economic event is approaching", icon: AlertTriangle },
];

export const STRATEGIES: Array<{ value: StrategyType; title: string; description: string }> = [
  { value: "LONG_CALL", title: "Long Call", description: "Bullish with limited downside" },
  { value: "LONG_PUT", title: "Long Put", description: "Bearish with limited downside" },
  { value: "BULL_CALL_SPREAD", title: "Bull Call Spread", description: "Defined-risk bullish spread" },
  { value: "BEAR_PUT_SPREAD", title: "Bear Put Spread", description: "Defined-risk bearish spread" },
  { value: "BULL_PUT_SPREAD", title: "Bull Put Spread", description: "Bullish credit spread" },
  { value: "BEAR_CALL_SPREAD", title: "Bear Call Spread", description: "Bearish credit spread" },
  { value: "LONG_STRADDLE", title: "Long Straddle", description: "Profit from a large move either way" },
  { value: "LONG_STRANGLE", title: "Long Strangle", description: "Lower-cost volatility strategy" },
  { value: "IRON_CONDOR", title: "Iron Condor", description: "Range-bound premium strategy" },
  { value: "BUTTERFLY", title: "Butterfly", description: "Target a precise price range" },
  { value: "CALENDAR_SPREAD", title: "Calendar Spread", description: "Time-decay driven, same strike" },
];

/**
 * Preferred-strategy picker (Settings + onboarding). Off: every strategy is
 * evaluated for every stock and the radar suggests the best one - the backend
 * ignores saved lists too (APPLY_PREFERRED_STRATEGIES=false). Flip both to
 * bring the picker back; saved choices are cleared on the next save meanwhile.
 */
export const STRATEGY_PREFERENCES_ENABLED = false;
