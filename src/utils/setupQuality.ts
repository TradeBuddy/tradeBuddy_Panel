import type { OpportunityGradeDto } from "../api/types";

/** States that read as "go" - a Low-grade setup must never wear them in plain green. */
const GO_STATES = new Set(["QUALIFIED", "READY", "ACTIVE", "STRENGTHENING"]);

/**
 * A setup that passed the radar's hard checks but whose own grade is Low (most often a poor
 * reward/risk). It can still be locked, but it is shown as weak and asks before locking.
 */
export function isWeakSetup(opp: { grade?: Pick<OpportunityGradeDto, "level"> | null }): boolean {
  return opp.grade?.level === "LOW";
}

/** The signal pill: class and label, with "go" states on a Low-grade setup marked as weak. */
/** The engine calls a confirmed setup QUALIFIED; to a trader - and next to "Ready for N min" - it is Ready. */
const stateText = (state: string, label: (value: string) => string) => (state === "QUALIFIED" ? "Ready" : label(state));

export function signalPill(state: string, weak: boolean, label: (value: string) => string): { className: string; text: string } {
  if (weak && GO_STATES.has(state)) return { className: "weak_setup", text: `${stateText(state, label)} · Low grade` };
  return { className: state.toLowerCase(), text: stateText(state, label) };
}

/** One plain sentence on why a Low-grade setup is weak - its risk vs its best case, when both are known. */
export function weakReason(opp: { grade?: Pick<OpportunityGradeDto, "summary" | "cap"> | null; maxLoss?: number | null; maxProfit?: number | null }, money: (value: number) => string): string {
  const odds = opp.maxLoss && opp.maxProfit ? ` You would risk ${money(opp.maxLoss)} to make at most ${money(opp.maxProfit)} per lot - one full loss takes about ${Math.max(1, Math.round(opp.maxLoss / opp.maxProfit))} full wins to recover.` : "";
  const why = (opp.grade?.cap ?? opp.grade?.summary ?? "The radar grades this setup Low").trim();
  return `${/[.!?]$/.test(why) ? why : `${why}.`}${odds}`;
}
