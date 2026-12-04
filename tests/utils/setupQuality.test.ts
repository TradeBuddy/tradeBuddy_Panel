import { describe, expect, it } from "vitest";
import { isWeakSetup, signalPill, weakReason } from "../../src/utils/setupQuality";

const label = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();
const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;

describe("setup quality", () => {
  it("a Low-grade setup never wears a plain green 'go' state", () => {
    expect(isWeakSetup({ grade: { level: "LOW" } })).toBe(true);
    expect(signalPill("QUALIFIED", true, label)).toEqual({ className: "weak_setup", text: "Ready · Low grade" });
    expect(signalPill("QUALIFIED", false, label)).toEqual({ className: "qualified", text: "Ready" });
    // States that aren't a "go" keep their own look.
    expect(signalPill("WATCH", true, label)).toEqual({ className: "watch", text: "Watch" });
  });
  it("says why in plain numbers: the risk, the best case, and how many wins one loss costs", () => {
    expect(weakReason({ grade: { cap: "Reward/risk below 0.25 caps the grade at Low", summary: "Low" }, maxLoss: 22074, maxProfit: 2926 }, money))
      .toBe("Reward/risk below 0.25 caps the grade at Low. You would risk ₹22,074 to make at most ₹2,926 per lot - one full loss takes about 8 full wins to recover.");
    expect(weakReason({ grade: null }, money)).toBe("The radar grades this setup Low.");
  });
});
