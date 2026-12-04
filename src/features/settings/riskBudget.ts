import type { RiskLevel } from "../../api/types";

/** The Futures Radar sizes every trade at this share of capital (platform-wide; backend futures radar config). */
export const FUTURES_RISK_PER_TRADE_PCT = 0.25;

export interface RiskBudgets {
  /** Options Radar: min(capital x pct%, the risk level's cap); the cap alone when no capital is set. Null = unknown. */
  options: number | null;
  /** The risk level's cap is what limits the Options budget (capital x pct% is higher). */
  cappedByLevel: boolean;
  levelCap: number | null;
  /** Futures Radar: capital x 0.25%, or null without capital. */
  futures: number | null;
}

/**
 * The per-trade risk budgets exactly as the server computes them (radarOutput sizing): the Options Radar takes the
 * user's own % of capital, never above the cap for their risk level; the Futures Radar uses a fixed 0.25%.
 */
export function riskBudgets(capital: number | null, pct: number, riskLevel: RiskLevel, caps: Partial<Record<RiskLevel, number>> | undefined): RiskBudgets {
  const levelCap = caps?.[riskLevel] ?? null;
  const byCapital = capital !== null && capital > 0 && Number.isFinite(pct) && pct > 0 ? (capital * pct) / 100 : null;
  let options: number | null;
  if (byCapital === null) options = levelCap;
  else options = levelCap === null ? byCapital : Math.min(byCapital, levelCap);
  return {
    options: options === null ? null : Math.round(options),
    cappedByLevel: byCapital !== null && levelCap !== null && byCapital > levelCap,
    levelCap,
    futures: capital !== null && capital > 0 ? Math.round((capital * FUTURES_RISK_PER_TRADE_PCT) / 100) : null,
  };
}

/** The server accepts 0.1-5 (%). */
export const validRiskPercent = (value: number) => Number.isFinite(value) && value >= 0.1 && value <= 5;
