import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { autoPilotLevelsText } from "../../../src/features/lockedTrades/autoPilotLevels";
import { AutoPilotLevelsLine } from "../../../src/pages/LockedTradesPage";
import type { AutoPilotLevelsDto, LockedTradeDto } from "../../../src/api/types";

const plan: AutoPilotLevelsDto = {
  rule: "PLAN",
  targetNetPnl: 2000,
  stopNetPnl: -2600,
  indexStop: null,
  timeExit: null,
  detail: "Auto-pilot will book profit at ₹2,000; cut the loss at -₹2,600 (₹2,000 stop + ₹600 spread and charges paid to enter)",
};
const momentum: AutoPilotLevelsDto = { rule: "MIDDAY_MOMENTUM", targetNetPnl: 6087, stopNetPnl: null, indexStop: 23623.45, timeExit: "15:15", detail: "Midday momentum: stop if NIFTY < 23623.45, out by 15:15" };

describe("auto-pilot's own exit levels", () => {
  it("₹ target and stop for a plan position", () => {
    expect(autoPilotLevelsText(plan)).toEqual({ target: "+₹2,000", stop: "-₹2,600", when: null });
  });

  it("an experiment stops on the underlying and is out by a time", () => {
    expect(autoPilotLevelsText(momentum, "NIFTY")).toEqual({ target: "+₹6,087", stop: "stop if NIFTY crosses 23,623.45", when: "out by 15:15" });
    expect(autoPilotLevelsText({ ...momentum, rule: "GAP_FADE", targetNetPnl: null }, "NIFTY").target).toBe("no fixed target");
  });

  it("the trade card states the rule, with the full sentence on hover; nothing for a position it doesn't manage", () => {
    const trade = { underlyingSymbol: "RELIANCE", autoPilot: plan } as unknown as LockedTradeDto;
    const { container, rerender } = render(<AutoPilotLevelsLine trade={trade} />);
    expect(container.textContent).toBe("Auto-pilot: books at +₹2,000 · cuts at -₹2,600 (after charges)");
    expect(screen.getByTitle(plan.detail)).toBeInTheDocument();
    rerender(<AutoPilotLevelsLine trade={{ ...trade, autoPilot: null } as LockedTradeDto} />);
    expect(container.textContent).toBe("");
  });
});
