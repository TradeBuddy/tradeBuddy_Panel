import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { FuturesAutoPilotDto } from "../../../src/api/futuresApi";

let data: FuturesAutoPilotDto | undefined;
const save = vi.fn();
vi.mock("../../../src/api/futuresApi", () => ({
  useGetFuturesAutoPilotQuery: () => ({ data, isError: false }),
  useSetFuturesAutoPilotMutation: () => [save, { isLoading: false }],
}));
const { FuturesAutoPilot } = await import("../../../src/features/futures/FuturesAutoPilot");

const base: FuturesAutoPilotDto = { enabled: false, includeResearch: false, paperOnly: true, capital: 500000, riskPerTradePct: 0.25, trades: [], waiting: [] };
const view = () => render(<MemoryRouter><FuturesAutoPilot /></MemoryRouter>);

beforeEach(() => { save.mockReset(); save.mockReturnValue({ unwrap: () => Promise.resolve({}) }); });

describe("Futures paper auto-pilot panel", () => {
  it("is clearly paper-only and switches on", async () => {
    data = base;
    view();
    expect(screen.getByText("paper only")).toBeInTheDocument();
    expect(screen.getByText(/It never places a real order/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("switch", { name: "Futures auto-pilot" }));
    expect(save).toHaveBeenCalledWith({ enabled: true });
  });
  it("when on, says it is sized from the practice account, not the user's own capital", () => {
    data = { ...base, enabled: true, capital: 1000000, riskPerTradePct: 2 };
    view();
    expect(screen.getByText(/from this practice account \(.*10,00,000.*\), up to 2% at risk/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("lists its trades with results, marks research, and shows why it skipped", () => {
    data = { ...base, enabled: true, waiting: [{ signalId: "s2", at: "2026-12-03T05:31:00Z", reason: "price outside the entry zone" }], trades: [
      { orderId: "o1", at: "2026-12-03T05:30:00Z", symbol: "NIFTY FUT 29 DEC 26", side: "BUY", lots: 1, status: "FILLED", rejectReason: null, fillPrice: 26010, stopLoss: 25950, target: 26100, research: true, profile: "INTRADAY",
        position: { status: "CLOSED", exitReason: "TARGET", realizedPnl: 5850 } },
    ] };
    view();
    expect(screen.getByLabelText("Auto-pilot trades")).toHaveTextContent("NIFTY FUT 29 DEC 26research");
    expect(screen.getByText("₹5,850 · target")).toBeInTheDocument();
    expect(screen.getByText(/Last skipped: price outside the entry zone/)).toBeInTheDocument();
  });
});
