/**
 * Plain words for the radar's no-trade reason codes (backend reasonCodes.ts) - what a trader
 * would say, not the engine's constant names. Unknown codes fall back to a readable form.
 */
const REASON_LABEL: Record<string, string> = {
  YOUR_SETTINGS: "filtered by your settings",
  DATA_STALE: "prices not live",
  DATA_CONFLICT: "prices don't agree",
  MISSING_DATA: "data missing",
  MARKET_UNSTABLE: "market too jumpy",
  FAILED_BREAKOUT: "breakout failed",
  GAP_UNRESOLVED: "opening gap not settled",
  NO_DIRECTIONAL_EDGE: "no clear direction",
  NO_RANGE_EDGE: "no clear range",
  RANGE_UNSTABLE: "range not holding",
  SHORT_STRIKES_INSIDE_RANGE: "sold strikes too close to price",
  SUPPORT_TOO_CLOSE: "support too close",
  RESISTANCE_TOO_CLOSE: "resistance too close",
  TARGET_BLOCKED: "target blocked by a level",
  TARGET_TOO_FAR: "target too far",
  IV_TOO_HIGH: "options too expensive (IV high)",
  IV_TOO_LOW: "premium too thin (IV low)",
  EXPECTED_MOVE_MISMATCH: "expected move doesn't fit",
  PREMIUM_TOO_EXPENSIVE: "premium too expensive",
  PREMIUM_TOO_LOW: "premium too small after costs",
  EXPECTED_EDGE_BELOW_COSTS: "costs eat the expected profit",
  NO_VOL_EXPANSION_EVIDENCE: "no sign of a big move",
  PROFIT_ZONE_TOO_NARROW: "profit zone too narrow",
  EVENT_RISK: "event before expiry",
  LIQUIDITY_FAILURE: "options too illiquid",
  SPREAD_TOO_WIDE: "bid/ask spread too wide",
  INSUFFICIENT_DEPTH: "not enough quantity on offer",
  MAX_LOSS_TOO_HIGH: "max loss too high",
  RISK_REWARD_TOO_LOW: "reward too small for the risk",
  BREAKEVEN_TOO_FAR: "breakeven too far",
  THETA_TOO_HIGH: "time decay too costly",
  GAMMA_RISK_TOO_HIGH: "too sensitive near expiry",
  PORTFOLIO_RISK: "your open risk limits",
  RISK_BUDGET_EXCEEDED: "your risk budget is used up",
  INSUFFICIENT_HISTORY: "not enough price history",
  HISTORICAL_EDGE_NEGATIVE: "lost money historically",
  MODEL_UNCERTAINTY: "model unsure",
  EXPIRY_RISK: "too close to expiry",
  ENTRY_MOVED: "entry price moved",
  OPPORTUNITY_EXPIRED: "setup expired",
  CONTRACT_UNAVAILABLE: "no suitable contracts",
  STRATEGY_DISABLED: "strategy turned off",
  USER_PREFERENCE: "excluded by your preferences",
  SESSION_CLOSED: "market closed",
  NO_STRATEGY_PASSES: "no strategy passed every check",
  RESTRICTED_STRATEGY: "strategy restricted",
  LOW_CONFIDENCE: "confidence too low",
  INSUFFICIENT_CAPITAL: "needs more capital than you set",
  NO_TRADE: "no trade",
};

export function reasonLabel(code: string): string {
  return REASON_LABEL[code] ?? code.toLowerCase().replace(/_/g, " ");
}

/** Stocks with no setup grouped by their main reason, most common first - "why is the radar empty?" in one line. */
export function summarizeNoSetup(rows: Array<{ codes: string[] }>, limit = 4): Array<{ code: string; label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const main = row.codes[0] ?? "NO_STRATEGY_PASSES";
    counts.set(main, (counts.get(main) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([code, count]) => ({ code, label: reasonLabel(code), count }));
}
