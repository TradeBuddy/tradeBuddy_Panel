import { describe, expect, it } from "vitest";
import { reasonLabel, summarizeNoSetup } from "../../../src/features/radar/reasonLabels";

describe("no-setup reasons in plain words", () => {
  it("translates engine codes, and makes unknown ones readable", () => {
    expect(reasonLabel("LIQUIDITY_FAILURE")).toBe("options too illiquid");
    expect(reasonLabel("RISK_REWARD_TOO_LOW")).toBe("reward too small for the risk");
    expect(reasonLabel("SOMETHING_NEW")).toBe("something new");
  });
  it("groups stocks by their main reason, most common first", () => {
    const rows = [{ codes: ["NO_DIRECTIONAL_EDGE"] }, { codes: ["NO_DIRECTIONAL_EDGE", "EVENT_RISK"] }, { codes: ["EVENT_RISK"] }, { codes: [] }];
    expect(summarizeNoSetup(rows)).toEqual([
      { code: "NO_DIRECTIONAL_EDGE", label: "no clear direction", count: 2 },
      { code: "EVENT_RISK", label: "event before expiry", count: 1 },
      { code: "NO_STRATEGY_PASSES", label: "no strategy passed every check", count: 1 },
    ]);
  });
});
