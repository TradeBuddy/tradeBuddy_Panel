import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { TradeOutcomeItemDto, TradeOutcomesDto } from "../../src/api/types";

const { state } = vi.hoisted(() => ({ state: { data: undefined as unknown } }));
vi.mock("../../src/api/tradesApi", () => ({
  useGetTradeOutcomesQuery: () => ({ data: state.data, isLoading: false, isError: false }),
}));

import { OutcomesTab, duration } from "../../src/features/lockedTrades/OutcomesTab";

const stats = (count: number, wins: number, total: number) => ({ count, wins, winRate: count ? Math.round((wins / count) * 100) : null, total, avg: count ? total / count : null });

function item(overrides: Partial<TradeOutcomeItemDto> = {}): TradeOutcomeItemDto {
  return {
    id: "p1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", lockKind: "STRATEGY", sourceStrategy: null, tradeState: "EXITED", monitorStatus: "CLOSED", lots: 2,
    lockedAt: "2026-10-19T04:00:00.000Z", enteredAt: "2026-10-19T04:00:00.000Z", closedAt: "2026-10-19T06:00:00.000Z", outcome: "CLOSED_BY_USER",
    peakPnl: 4000, peakAt: "2026-10-19T05:00:00.000Z", troughPnl: -500, troughAt: null, targetReachedAt: "2026-10-19T04:50:00.000Z",
    firstTargetAlert: { at: "2026-10-19T04:50:00.000Z", pnl: 3800, deliveredAt: null }, final: { value: 2000, kind: "REALIZED" }, missedProfitEstimate: 2000,
    timing: { startedAt: "2026-10-19T04:00:00.000Z", endedAt: "2026-10-19T06:00:00.000Z", heldMinutes: 120, toPeakMinutes: 60, toTargetMinutes: 50, afterPeakMinutes: 60, alertToExitMinutes: 70, session: "OPEN" },
    capturePercent: 50, verdict: { code: "PROFIT", label: "Profit - some left on the table" }, open: false,
    ...overrides,
  };
}

function outcomes(overrides: Partial<TradeOutcomesDto> = {}): TradeOutcomesDto {
  return {
    items: [item(), item({ id: "i1", underlyingSymbol: "TCS", tradeState: "IDEA", monitorStatus: "MONITORING", closedAt: null, final: { value: 900, kind: "SIMULATED_LATEST" }, capturePercent: null, verdict: { code: "OPEN", label: "Still running" }, open: true })],
    record: { ...stats(1, 1, 2000), avgWin: 2000, avgLoss: null, profitFactor: null, best: 2000, worst: 2000, avgHeldMinutes: 120, avgToPeakMinutes: 60, avgCapturePercent: 50, avgAfterPeakMinutes: 60, avgAlertToExitMinutes: 70 },
    ideaRecord: { count: 1, finished: 0, reachedTarget: 1, targetRate: 100, avgToTargetMinutes: 50, avgToPeakMinutes: 60, winRate: null, avgFinal: null },
    bySession: [{ key: "OPEN", label: "Opening (9:15-10:30)", positions: stats(1, 1, 2000), ideas: { count: 1, reachedTarget: 1 } }],
    byHold: [{ key: "SAME_DAY", label: "1 hour - 1 day", ...stats(1, 1, 2000) }],
    byStrategy: [{ strategy: "BULL_CALL_SPREAD", positions: stats(1, 1, 2000), ideas: { count: 1, reachedTarget: 1 } }],
    verdicts: [{ code: "PROFIT", label: "Profit - some left on the table", count: 1 }, { code: "OPEN", label: "Still running", count: 1 }],
    insights: ["Not enough finished trades yet to read a pattern - insights appear after a few more."],
    sampleNote: "Only 1 closed position so far - treat these numbers as an early read.",
    trackedIdeas: { label: "", count: 1, reachedTarget: 1, avgPeakSimulated: 4000, avgMissedProfitEstimate: null },
    actualTrades: { label: "", count: 1, realizedTotal: 2000, wins: 1, losses: 0 },
    alertEffectiveness: { label: "How the value moved after the first profit-target alert.", targetAlerts: 1, avgPnlAtTargetAlert: 3800, avgFinalAfterTargetAlert: 2000 },
    ...overrides,
  };
}

const renderTab = () => render(<MemoryRouter><OutcomesTab /></MemoryRouter>);

describe("duration", () => {
  it("reads like a person would say it", () => {
    expect([duration(45), duration(190), duration(120), duration(3000), duration(null)]).toEqual(["45m", "3h 10m", "2h", "2d 2h", "—"]);
  });
});

describe("OutcomesTab", () => {
  it("shows the record, the timing read and what slipped away after the target alert", () => {
    state.data = outcomes();
    renderTab();
    const record = screen.getByLabelText("Your record");
    expect(within(record).getByText("+₹2,000")).toBeInTheDocument();
    expect(within(record).getByText("2h")).toBeInTheDocument();
    expect(within(record).getByText("50%")).toBeInTheDocument();
    expect(within(record).getByText(/closed 1h 10m after a target alert/)).toBeInTheDocument();
    expect(screen.getByText(/Only 1 closed position so far/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "What the timing says" })).getByText(/Not enough finished trades/)).toBeInTheDocument();
    expect(screen.getByText("On average ₹1,800 slipped away after the alert.")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "By entry time (IST)" })).getByText("1 of 1 watched hit target")).toBeInTheDocument();
  });

  it("each trade shows when it peaked, when it hit target, how fast it was closed and how much was kept", async () => {
    state.data = outcomes();
    renderTab();
    const timeline = screen.getByRole("region", { name: "Trade by trade" });
    const row = within(timeline).getByRole("link", { name: "NIFTY · Bull Call Spread" }).closest("tr")!;
    expect(within(row).getByText("after 1h")).toBeInTheDocument();
    expect(within(row).getByText("Hit after 50m")).toBeInTheDocument();
    expect(within(row).getByText("closed 1h 10m after the alert")).toBeInTheDocument();
    expect(within(row).getByText("50%")).toBeInTheDocument();
    expect(within(row).getByText("Profit - some left on the table")).toBeInTheDocument();

    await userEvent.click(within(timeline).getByRole("button", { name: "Bought positions" }));
    expect(within(timeline).queryByRole("link", { name: /TCS/ })).not.toBeInTheDocument();
    await userEvent.click(within(timeline).getByRole("button", { name: "Watched setups" }));
    expect(within(timeline).getByRole("link", { name: /TCS/ })).toBeInTheDocument();
    await userEvent.click(within(timeline).getByRole("checkbox", { name: "Finished only" }));
    expect(within(timeline).getByText("Nothing here yet.")).toBeInTheDocument();
  });

  it("falls back to the original summary against an older server", () => {
    state.data = { ...outcomes(), record: undefined, insights: undefined, bySession: undefined, byHold: undefined };
    renderTab();
    expect(screen.getByText("Tracked ideas")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your record")).not.toBeInTheDocument();
  });

  it("says plainly when there is nothing yet", () => {
    state.data = outcomes({ items: [] });
    renderTab();
    expect(screen.getByText("No outcomes yet.")).toBeInTheDocument();
  });
});
