import type { HoldingOutlookDto } from "../api/types";

type WithChance = { probabilityOfProfit?: number | null; holdingOutlook?: HoldingOutlookDto | null };

/** The chance of profit to show: over your holding period when the server sent one, else the to-expiry figure. */
export function chanceOf(opp: WithChance): number | null {
  return opp.holdingOutlook?.probabilityOfProfit ?? opp.probabilityOfProfit ?? null;
}

/** "45%" + "chance of profit · Next 10 min", with what it measures in the tooltip. */
export function chanceText(opp: WithChance): { value: number; label: string; title: string } | null {
  const outlook = opp.holdingOutlook;
  if (outlook && outlook.probabilityOfProfit !== null) {
    const toExpiry = opp.probabilityOfProfit != null && outlook.model !== "EXPIRY" ? ` Held to expiry instead (before costs): ${Math.round(opp.probabilityOfProfit)}%.` : "";
    return {
      value: Math.round(outlook.probabilityOfProfit),
      label: `chance of profit · ${outlook.label}`,
      title: `Model chance the position is up when closed at the end of your holding period, after charges and the exit spread.${toExpiry}`,
    };
  }
  if (opp.probabilityOfProfit == null) return null;
  return { value: Math.round(opp.probabilityOfProfit), label: "chance of profit", title: "Model chance of a profit if held to expiry, before costs." };
}

/** "±35 (0.15%)" - the underlying's 1-sigma move over the hold. */
export function moveText(outlook: HoldingOutlookDto): string | null {
  const move = outlook.expectedMove;
  return move ? `±${Math.round(move.points).toLocaleString("en-IN")} (${move.percent.toFixed(2)}%)` : null;
}
