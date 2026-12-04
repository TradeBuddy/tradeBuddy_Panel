import { describe, expect, it } from "vitest";
import { riskBudgets, validRiskPercent } from "../../../src/features/settings/riskBudget";

const caps = { CONSERVATIVE: 10_000, MODERATE: 25_000, AGGRESSIVE: 50_000 };

/** Preferences shows the same per-trade budget the server sizes trades with (radarOutput): never 0.25% for Options. */
describe("per-trade risk budget", () => {
  it("Options: the user's % of capital - ₹5L at the default 1% is ₹5,000 (not the 0.25% the page used to show)", () => {
    expect(riskBudgets(500_000, 1, "MODERATE", caps)).toMatchObject({ options: 5_000, cappedByLevel: false, futures: 1_250 });
  });

  it("never above the cap for the risk level, and says so", () => {
    expect(riskBudgets(5_000_000, 1, "MODERATE", caps)).toMatchObject({ options: 25_000, cappedByLevel: true, levelCap: 25_000 });
    expect(riskBudgets(5_000_000, 1, "CONSERVATIVE", caps)).toMatchObject({ options: 10_000, cappedByLevel: true });
  });

  it("a higher % raises it - 3% of ₹5L fits a ₹11,370 trade", () => {
    expect(riskBudgets(500_000, 3, "MODERATE", caps).options).toBe(15_000);
  });

  it("without capital: the level's cap alone for Options, nothing for Futures", () => {
    expect(riskBudgets(null, 1, "AGGRESSIVE", caps)).toMatchObject({ options: 50_000, cappedByLevel: false, futures: null });
    expect(riskBudgets(null, 1, "MODERATE", undefined).options).toBeNull();
  });

  it("accepts 0.1% to 5%, like the server", () => {
    expect([0.1, 1, 5].every(validRiskPercent)).toBe(true);
    expect([0, 0.05, 5.5, Number.NaN].some(validRiskPercent)).toBe(false);
  });
});
