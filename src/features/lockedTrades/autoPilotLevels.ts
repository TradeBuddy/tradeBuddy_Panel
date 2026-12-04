import type { AutoPilotLevelsDto } from "../../api/types";
import { money, signedMoney } from "./format";

/**
 * Auto-pilot's own exit levels for a position it manages, as short display text. They're what it acts on - checked
 * against the net P&L after charges - and are usually much tighter than the radar plan's risk limit, so they replace
 * the plan's target/stop wherever a managed position is shown. Experiments stop on the underlying, not on ₹.
 */
export function autoPilotLevelsText(levels: AutoPilotLevelsDto, underlying?: string): { target: string; stop: string; when: string | null } {
  const target = levels.targetNetPnl !== null ? signedMoney(levels.targetNetPnl) : "no fixed target";
  const stop =
    levels.stopNetPnl !== null
      ? money(levels.stopNetPnl)
      : levels.indexStop !== null
        ? `stop if ${underlying ?? "the index"} crosses ${levels.indexStop.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
        : "no fixed stop";
  return { target, stop, when: levels.timeExit ? `out by ${levels.timeExit}` : null };
}

export const AUTO_PILOT_RULE_LABEL: Record<AutoPilotLevelsDto["rule"], string> = {
  PLAN: "Auto-pilot",
  GAP_FADE: "Gap-fade experiment",
  MIDDAY_MOMENTUM: "Midday-momentum experiment",
  INDICATOR: "Indicator auto-pilot",
};
