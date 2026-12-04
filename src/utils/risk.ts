import type { StrategyType } from "../api/types";

export type RiskTier = "LOW" | "MODERATE" | "HIGH";

export const RISK_ORDER: RiskTier[] = ["LOW", "MODERATE", "HIGH"];

/**
 * The opportunity-scoring endpoint doesn't return a risk tier per structure,
 * so this maps each strategy shape to a fixed tier (defined-risk credit
 * spreads/condors read as lower risk than naked long premium or straddles).
 * It's a UI categorization, not a computed risk metric.
 */
const STRATEGY_RISK: Record<StrategyType, RiskTier> = {
  BULL_PUT_SPREAD: "LOW",
  BEAR_CALL_SPREAD: "LOW",
  BUTTERFLY: "LOW",
  CALENDAR_SPREAD: "LOW",
  LONG_CALL: "MODERATE",
  LONG_PUT: "MODERATE",
  BULL_CALL_SPREAD: "MODERATE",
  BEAR_PUT_SPREAD: "MODERATE",
  IRON_CONDOR: "MODERATE",
  IRON_BUTTERFLY: "MODERATE",
  LONG_STRADDLE: "HIGH",
  LONG_STRANGLE: "HIGH",
  // Unlimited-risk (naked short) structures - always the highest tier.
  SHORT_STRADDLE: "HIGH",
  SHORT_STRANGLE: "HIGH",
  PUT_BUTTERFLY: "LOW",
  COVERED_CALL: "LOW",
  PROTECTIVE_PUT: "LOW",
  COLLAR: "LOW",
  DIAGONAL_SPREAD: "MODERATE",
  CALL_BACKSPREAD: "HIGH",
  PUT_BACKSPREAD: "HIGH",
  // 1:2 ratio spreads carry an uncovered short leg - unlimited/large risk.
  CALL_RATIO_SPREAD: "HIGH",
  PUT_RATIO_SPREAD: "HIGH",
};

/** Every strategy at or below this risk tier, sorted - null at HIGH (nothing is excluded). */
export function strategiesUpToRisk(maxRisk: RiskTier): StrategyType[] | null {
  if (maxRisk === "HIGH") return null;
  const limit = RISK_ORDER.indexOf(maxRisk);
  return (Object.keys(STRATEGY_RISK) as StrategyType[]).filter((strategy) => RISK_ORDER.indexOf(STRATEGY_RISK[strategy]) <= limit).sort();
}

export function riskTierForStrategy(strategy: StrategyType): RiskTier {
  return STRATEGY_RISK[strategy] ?? "MODERATE";
}

export function riskLabel(tier: RiskTier): string {
  return tier === "LOW" ? "Low" : tier === "HIGH" ? "High" : "Moderate";
}
