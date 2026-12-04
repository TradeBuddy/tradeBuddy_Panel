import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { OpportunityGradeDto, PnlDashboardDto, WatchlistItemDto } from "../../src/api/types";

const { state } = vi.hoisted(() => ({ state: { pnl: undefined as unknown, watchlist: [] as unknown[] } }));
vi.mock("../../src/api/tradesApi", () => ({
  LOCKED_LOOKUP_ARGS: { filter: "ALL", pageSize: 100 },
  useGetLockedTradesQuery: () => ({ data: { items: [], total: 0, page: 1, pageSize: 20, monitor: { lastPassAt: null, durationMs: null, intervalMs: 15000 } }, isLoading: false, isError: false, isFetching: false }),
  useGetTradeOutcomesQuery: () => ({ data: undefined, isLoading: true }),
  useGetPnlDashboardQuery: () => ({ data: state.pnl, isLoading: false, isError: false }),
}));
vi.mock("../../src/api/watchlistApi", () => ({
  useGetWatchlistQuery: () => ({ data: state.watchlist, isLoading: false, isError: false }),
  useRemoveFromWatchlistMutation: () => [vi.fn(), { isLoading: false }] as const,
}));

import { LockedTradesPage } from "../../src/pages/LockedTradesPage";
import { PnlPage } from "../../src/pages/PnlPage";
import { GradeBreakdown, GradeChip } from "../../src/components/GradeChip";

const ref = (id: string, underlyingSymbol: string) => ({ id, underlyingSymbol, strategy: "BULL_CALL_SPREAD", lockKind: "STRATEGY" as const, sourceStrategy: null });

describe("P&L page", () => {
  it("shows realized, current estimated, missed profit, ideas and history as separate sections", () => {
    state.pnl = {
      realized: { label: "Realized P&L - closed positions.", total: 900, closedCount: 1, wins: 1, losses: 0, items: [{ ...ref("c1", "FINNIFTY"), closed: true, closedAt: "2026-10-12T06:00:00.000Z", realized: 900, charges: 60, lotsClosed: 1, lots: 1, exits: [] }], closedWithoutPrices: [] },
      openEstimated: { label: "Current estimated P&L - not realized.", total: -300, unavailable: 1, items: [{ ...ref("o1", "BANKNIFTY"), pnl: -300, kind: "ESTIMATED", asOf: null, note: "", peakPnl: 1200, givenBackFromPeak: 1500, verification: "UNVERIFIED" }] },
      ideasSimulated: { label: "Simulated - Not part of your P&L.", total: 450, items: [{ ...ref("i1", "NIFTY"), pnl: 450, asOf: null, peakPnl: 600 }] },
      missedProfit: { label: "Estimated profit not captured - never a realized loss.", totalEstimate: 2475, items: [{ ...ref("c1", "FINNIFTY"), tradeState: "EXITED", peakPnl: 3375, peakAt: "2026-10-12T05:30:00.000Z", targetReachedAt: null, firstTargetAlertAt: null, finalValue: 900, finalKind: "REALIZED", missedEstimate: 2475 }], openGiveBack: [{ id: "o1", underlyingSymbol: "BANKNIFTY", strategy: "BULL_CALL_SPREAD", peakPnl: 1200, pnl: -300, givenBackFromPeak: 1500 }] },
      history: [{ id: "e1", at: "2026-10-12T06:00:00.000Z", kind: "EXITED", tradeId: "c1", underlyingSymbol: "FINNIFTY", strategy: "BULL_CALL_SPREAD", pnl: 900 }],
    } satisfies PnlDashboardDto;
    render(<MemoryRouter initialEntries={["/pnl"]}><PnlPage /></MemoryRouter>);
    const realized = screen.getByRole("region", { name: "Realized P&L" });
    expect(within(realized).getAllByText("+₹900").length).toBeGreaterThan(0);
    const open = screen.getByRole("region", { name: "Current estimated P&L" });
    expect(within(open).getAllByText("-₹300").length).toBeGreaterThan(0);
    expect(within(open).getByText(/without fresh prices - not in the total/)).toBeInTheDocument();
    const missed = screen.getByRole("region", { name: "Missed profit (estimate)" });
    expect(within(missed).getAllByText("₹2,475")).toHaveLength(2); // the section total and the row
    expect(within(missed).getByText("₹1,500 given back")).toBeInTheDocument();
    expect(within(missed).getByText(/never a realized loss/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Ideas (simulated)" })).getByText(/Not part of your P&L/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Trade history" })).getByText("Exited")).toBeInTheDocument();
  });
});

describe("watchlist changes", () => {
  it("shows what changed since the stock was added, and flags a new setup", () => {
    state.watchlist = [
      { id: "w1", underlyingSymbol: "TCS", strategy: null, createdAt: "2026-10-12T04:00:00.000Z", radar: { strategy: "BULL_CALL_SPREAD", strategyLabel: "Bull Call Spread", status: "READY", score: 80, lastRecalculated: new Date().toISOString(), grade: "HIGH" }, note: null, dataStatus: "LIVE", then: { at: "2026-10-12T04:00:00.000Z", spot: 4000, setup: null, prediction: null }, now: { at: "", spot: 4050, setup: null, prediction: null }, changes: ["Price up 1.25% (4000 -> 4050)", "New setup: Bull Call Spread (Ready)"], newSetup: true },
    ] satisfies WatchlistItemDto[];
    render(<MemoryRouter initialEntries={["/trades"]}><LockedTradesPage /></MemoryRouter>);
    const card = screen.getByRole("region", { name: "Watching TCS" });
    expect(within(card).getByText("New setup since added")).toBeInTheDocument();
    expect(within(card).getByText("Price up 1.25% (4000 -> 4050)")).toBeInTheDocument();
    expect(within(card).getByText("High")).toBeInTheDocument();
  });
});

describe("opportunity grade", () => {
  const grade: OpportunityGradeDto = {
    level: "MEDIUM",
    points: 7,
    factors: [
      { key: "direction", name: "Market direction", level: "HIGH", detail: "Prediction and trend agree with this structure" },
      { key: "riskReward", name: "Risk / reward", level: "HIGH", detail: "Reward 1.9x risk" },
      { key: "confidence", name: "Model confidence", level: "MEDIUM", detail: "..." },
      { key: "liquidity", name: "Liquidity", level: "HIGH", detail: "Widest leg spread 1.6%" },
      { key: "expectedProfit", name: "Expected profit", level: "LOW", detail: "No positive expected edge after costs" },
    ],
    cap: "Expected profit is weak - a setup can't be High with that",
    summary: "Medium: strong market direction, risk / reward, liquidity; weak expected profit.",
  };

  it("the chip carries the reasons, the breakdown lists every factor and the cap", () => {
    render(<GradeChip grade={grade} />);
    expect(screen.getByText("Medium")).toHaveAttribute("title", expect.stringContaining("Expected profit: Low - No positive expected edge after costs"));
    render(<GradeBreakdown grade={grade} />);
    expect(screen.getByText(/Capped: Expected profit is weak/)).toBeInTheDocument();
    expect(screen.getByText(/not a probability or a promise/)).toBeInTheDocument();
  });
});
