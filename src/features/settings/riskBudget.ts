import type { RiskLevel } from "../../api/types";

export interface RiskBudgets {
  /** Options Radar: min(capital x pct%, the risk level's cap); the cap alone when no capital is set. Null = unknown. */
  options: number | null;
  /** The risk level's cap is what limits the Options budget (capital x pct% is higher). */
  cappedByLevel: boolean;
  levelCap: number | null;
  /** Futures Radar: capital x pct%, or null without capital. */
  futures: number | null;
}

/**
 * The per-trade risk budgets exactly as the server computes them (radarOutput sizing): both take the
 * user's own % of capital; the Options Radar also never goes above the cap for their risk level.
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
    futures: byCapital === null ? null : Math.round(byCapital),
  };
}

/** The server accepts 0.1-5 (%). */
export const validRiskPercent = (value: number) => Number.isFinite(value) && value >= 0.1 && value <= 5;
