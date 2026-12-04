import { describe, expect, it } from "vitest";
import { RISK_ORDER, riskLabel, riskTierForStrategy } from "../../src/utils/risk";
import type { StrategyType } from "../../src/api/types";

describe("risk utils", () => {
  it("orders risk tiers from lowest to highest", () => {
    expect(RISK_ORDER).toEqual(["LOW", "MODERATE", "HIGH"]);
  });

  it("classifies defined-risk credit structures as LOW", () => {
    expect(riskTierForStrategy("BULL_PUT_SPREAD")).toBe("LOW");
    expect(riskTierForStrategy("BEAR_CALL_SPREAD")).toBe("LOW");
    expect(riskTierForStrategy("BUTTERFLY")).toBe("LOW");
  });

  it("classifies naked long premium / straddles as HIGH", () => {
    expect(riskTierForStrategy("LONG_STRADDLE")).toBe("HIGH");
    expect(riskTierForStrategy("LONG_STRANGLE")).toBe("HIGH");
  });

  it("classifies unlimited-risk short structures as HIGH and IRON_BUTTERFLY as MODERATE", () => {
    expect(riskTierForStrategy("SHORT_STRADDLE")).toBe("HIGH");
    expect(riskTierForStrategy("SHORT_STRANGLE")).toBe("HIGH");
    expect(riskTierForStrategy("IRON_BUTTERFLY")).toBe("MODERATE");
  });

  it("falls back to MODERATE for an unmapped strategy value", () => {
    expect(riskTierForStrategy("SOMETHING_NEW" as StrategyType)).toBe("MODERATE");
  });

  it("labels each tier for display", () => {
    expect(riskLabel("LOW")).toBe("Low");
    expect(riskLabel("MODERATE")).toBe("Moderate");
    expect(riskLabel("HIGH")).toBe("High");
  });
});
