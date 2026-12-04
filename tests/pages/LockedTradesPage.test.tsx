import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { LockedTradeDto } from "../../src/api/types";

const getLockedTrades = vi.fn();
vi.mock("../../src/api/tradesApi", () => ({
  LOCKED_LOOKUP_ARGS: { filter: "ALL", pageSize: 100 },
  useGetLockedTradesQuery: (...args: unknown[]) => getLockedTrades(...args),
  useGetTradeOutcomesQuery: () => ({ data: undefined, isLoading: true }),
  useArchiveTradeMutation: () => [vi.fn(), { isLoading: false }] as const,
}));
vi.mock("../../src/api/watchlistApi", () => ({
  useGetWatchlistQuery: () => ({ data: [{ id: "w1", underlyingSymbol: "TCS", strategy: null, createdAt: "", radar: null, note: "No qualifying setup right now: range too tight", dataStatus: "LIVE" }], isLoading: false, isError: false }),
  useRemoveFromWatchlistMutation: () => [vi.fn(), { isLoading: false }] as const,
}));

import { LockedTradesPage } from "../../src/pages/LockedTradesPage";

const LEGS = [
  { action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27", instrumentKey: "a", symbol: "a", ltp: 140, bid: 139, ask: 141, volume: 1, oi: 1, lotSize: 75, entryPrice: 141 },
  { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27", instrumentKey: "b", symbol: "b", ltp: 75, bid: 74, ask: 76, volume: 1, oi: 1, lotSize: 75, entryPrice: 74 },
] as LockedTradeDto["legs"];

function trade(overrides: Partial<LockedTradeDto> = {}): LockedTradeDto {
  return {
    id: "t1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", expiry: "2026-10-27", nearestExpiry: "2026-10-27", lots: 1, exitedLots: 0, lotSize: 75, legs: LEGS,
    entryNetPerUnit: -67, maxLoss: 5000, maxProfit: 10000, exitPlan: { kind: "DEBIT", entryPerUnit: 67, targetPnl: 4000, stopPnl: -2400 } as never, invalidationLevels: null,
    tradeState: "IDEA", monitorStatus: "IMPROVING", status: "ACTIVE", paused: false,
    snapshot: { spot: 24950, score: 82, confidenceLevel: "HIGH", riskRewardRatio: 2, entry: { kind: "DEBIT", entryPerUnit: 67, netPremium: -5025 }, missing: [] } as never,
    current: { evaluatedAt: new Date().toISOString(), marketOpen: true, monitorStatus: "IMPROVING", reasons: ["Simulated P&L ₹1,500 - conditions unchanged"], pnl: 1500, pnlMid: 1650, pnlKind: "SIMULATED", reliable: true, valuePerUnit: 87, entryValuePerUnit: 67, spot: 25050, ivChangePercent: 2, netDelta: 15, remainingRiskReward: 1.3, hoursToExpiry: 200, oldestQuoteAt: new Date().toISOString(), missingLegs: [], staleLegs: [], legs: [], radar: { live: true, score: 79, alternative: null } },
    pnl: { value: 1500, kind: "SIMULATED", asOf: new Date().toISOString(), note: "Simulated - this idea was not traded." },
    realizedPnl: null, chargesEstimate: 60, peakPnl: 1500, peakAt: null, troughPnl: 0, troughAt: null, targetReachedAt: null,
    verification: "UNVERIFIED", verifiedAt: null, verificationNote: null, enteredAt: null, entryFills: null, exits: [], outcome: null, expiryOutcome: null, missedProfitEstimate: null,
    alertRules: null, effectiveRules: { targetPnl: 4000, stopPnl: -2400, protectArmPnl: 2000, giveBackPercent: 40, lossAlertPnl: -1800, expiryReminderHours: [48, 24, 4, 1] },
    dataStale: false, lastQuoteAt: new Date().toISOString(), lockedAt: "2026-10-12T05:00:00.000Z", closedAt: null, closeReason: null, updatedAt: new Date().toISOString(),
    pendingAlerts: 0, pendingSeverity: null,
    ...overrides,
  };
}

function list(items: LockedTradeDto[]) {
  return { data: { items, total: items.length, page: 1, pageSize: 20, monitor: { lastPassAt: new Date().toISOString(), durationMs: 20, intervalMs: 15000 } }, isLoading: false, isError: false, isFetching: false };
}

const renderPage = (path = "/trades") => render(<MemoryRouter initialEntries={[path]}><LockedTradesPage /></MemoryRouter>);

beforeEach(() => getLockedTrades.mockReset());

describe("LockedTradesPage", () => {
  it("labels an idea's P&L as simulated and an entered position's as estimated, not verified", () => {
    getLockedTrades.mockReturnValue(
      list([
        trade(),
        trade({ id: "t2", underlyingSymbol: "BANKNIFTY", tradeState: "ENTERED", pnl: { value: -800, kind: "ESTIMATED", asOf: null, note: "Estimated at executable bid/ask from the entry you recorded - not broker-verified." } }),
      ])
    );
    renderPage();
    const idea = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(idea).getByText("Simulated P&L")).toBeInTheDocument();
    expect(within(idea).getByText("+₹1,500")).toBeInTheDocument();
    expect(within(idea).getByText("On watchlist")).toBeInTheDocument();
    expect(within(idea).getByRole("button", { name: "Buy NIFTY BULL_CALL_SPREAD" })).toBeInTheDocument();
    expect(within(idea).getByRole("button", { name: "Remove NIFTY BULL_CALL_SPREAD from watchlist" })).toBeInTheDocument();
    expect(within(idea).getByText("Potential max profit / lot")).toBeInTheDocument();
    expect(within(idea).getByText("₹10,000")).toBeInTheDocument();
    const entered = screen.getByRole("region", { name: "BANKNIFTY Bull Call Spread" });
    expect(within(entered).getByText("Estimated P&L")).toBeInTheDocument();
    expect(within(entered).getByText("Not broker-verified")).toBeInTheDocument();
  });

  it("never shows a profit figure when data is stale", () => {
    getLockedTrades.mockReturnValue(list([trade({ monitorStatus: "DATA_STALE", dataStale: true, pnl: { value: null, kind: null, asOf: null, note: "Not available - live prices are stale or incomplete." } })]));
    renderPage();
    // The badge stays calm; the finer status is on hover, and no P&L is claimed.
    expect(screen.getByText("Active")).toHaveAttribute("title", "Monitor: Data stale");
    expect(screen.getByText("Not available")).toBeInTheDocument();
    expect(screen.queryByText("+₹1,500")).not.toBeInTheDocument();
  });

  it("shows original vs current, status, pending alerts and data age - ratios rounded", () => {
    getLockedTrades.mockReturnValue(list([trade({ pendingAlerts: 2, pendingSeverity: "HIGH", snapshot: { ...trade().snapshot!, riskRewardRatio: 2.998739555881091 } })]));
    renderPage();
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).getByText("Active")).toHaveAttribute("title", "Monitor: Opportunity improving");
    expect(within(card).getByText("Model fit")).toBeInTheDocument();
    expect(within(card).getByText("High confidence at lock")).toBeInTheDocument();
    expect(within(card).getByText("3.00")).toBeInTheDocument();
    expect(within(card).queryByText(/2\.9987/)).not.toBeInTheDocument();
    expect(within(card).getByText(/2 alerts/)).toBeInTheDocument();
    expect(within(card).getByText(/^Data/)).toBeInTheDocument();
  });

  it("places the P&L between the risk limit and the target", () => {
    getLockedTrades.mockReturnValue(list([trade()]));
    renderPage();
    const meter = within(screen.getByRole("region", { name: "NIFTY Bull Call Spread" })).getByRole("meter", { name: "P&L between risk limit and target" });
    expect(meter).toHaveAttribute("aria-valuenow", "1500");
    expect(meter).toHaveAttribute("aria-valuemin", "-2400");
    expect(meter).toHaveAttribute("aria-valuemax", "4000");
  });

  it("summarises simulated and estimated money separately and counts what needs attention", () => {
    getLockedTrades.mockReturnValue(
      list([
        trade({ monitorStatus: "REVIEW_REQUIRED" }),
        trade({ id: "t2", underlyingSymbol: "BANKNIFTY", tradeState: "ENTERED", monitorStatus: "REVIEW_REQUIRED", pnl: { value: -800, kind: "ESTIMATED", asOf: null, note: "" } }),
      ])
    );
    renderPage();
    const summary = screen.getByLabelText("Watchlist summary");
    // One list: locked setups and followed stocks are counted together.
    expect(within(summary).getByText("Watching").nextSibling).toHaveTextContent("2");
    expect(within(summary).getByText("Ideas (simulated)")).toBeInTheDocument();
    expect(within(summary).getByText("+₹1,500")).toBeInTheDocument();
    expect(within(summary).getByText("Holdings (estimated)")).toBeInTheDocument();
    expect(within(summary).getByText("-₹800")).toBeInTheDocument();
    expect(within(summary).getByText("Need attention").nextSibling).toHaveTextContent("1");
  });

  it("filters and sorts through the API", async () => {
    getLockedTrades.mockReturnValue(list([]));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Profit target reached" }));
    expect(getLockedTrades).toHaveBeenCalledWith(expect.objectContaining({ filter: "PROFIT_TARGET", page: 1 }), expect.anything());
    await userEvent.selectOptions(screen.getByRole("combobox"), "expiry");
    expect(getLockedTrades).toHaveBeenCalledWith(expect.objectContaining({ sort: "expiry" }), expect.anything());
    expect(screen.getByText("Nothing on your watchlist matches this filter.")).toBeInTheDocument();
  });

  it("a followed stock sits in the same list and says plainly when the radar has nothing", () => {
    getLockedTrades.mockReturnValue(list([]));
    renderPage();
    expect(screen.getByText("TCS")).toBeInTheDocument();
    expect(screen.getByText(/No qualifying setup right now/)).toBeInTheDocument();
  });

  it("a fresh idea leads with ≈ ₹0 and shows what closing at bid/ask after charges would give", () => {
    getLockedTrades.mockReturnValue(list([trade({ monitorStatus: "MONITORING", pnl: { value: 0, pnlMid: 0, pnlNetExecutable: -1420, costs: { entrySpread: 750, exitSpread: 600, charges: 70, total: 1420 }, kind: "SIMULATED", asOf: new Date().toISOString(), note: "Simulated - mid prices now vs mid at lock." } })]));
    renderPage();
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).getByText("₹0")).toBeInTheDocument();
    const after = within(card).getByText(/After spread & charges/);
    expect(after).toHaveTextContent("-₹1,420");
    expect(after).toHaveAttribute("title", "Difference: entry spread ₹750 + exit spread ₹600 + charges ₹70. Exit rules use this after-cost value.");
    expect(within(card).queryByText(/can create a starting loss/)).not.toBeInTheDocument();
    expect(within(card).getByText(/≈ flat/)).toBeInTheDocument();
    // The range bar sits on the after-cost basis the stop and target are checked on.
    expect(within(card).getByRole("meter", { name: "P&L between risk limit and target" })).toHaveAttribute("aria-valuenow", "-1420");
  });

  it("a move bigger than the cost to trade it is coloured, not called flat", () => {
    getLockedTrades.mockReturnValue(list([trade({ pnl: { value: -2100, pnlNetExecutable: -3500, costs: { entrySpread: 750, exitSpread: 600, charges: 50, total: 1400 }, kind: "SIMULATED", asOf: new Date().toISOString(), note: "n" } })]));
    renderPage();
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).getByText("-₹2,100")).toHaveClass("text-loss");
    expect(within(card).queryByText(/≈ flat/)).not.toBeInTheDocument();
  });

  it("the badge follows the server's displayStatus", () => {
    getLockedTrades.mockReturnValue(list([trade({ monitorStatus: "REVIEW_REQUIRED", displayStatus: "REVIEW_REQUIRED" })]));
    renderPage();
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).getByText("Review now")).toHaveAttribute("title", "Monitor: Review required");
  });
});

describe("LockedTradesPage - wording for ideas and bought options", () => {
  it("an untraded idea is never told to 'exit'; a bought option's maximum is not shown as a plan number", () => {
    getLockedTrades.mockReturnValue(list([trade({ strategy: "LONG_PUT", tradeState: "IDEA", recommendation: "EXIT", maxProfit: 809268, maxLoss: 9582, current: { ...trade().current!, recommendation: { ...({} as never), action: "EXIT" } } })]));
    renderPage();
    const card = screen.getByRole("region", { name: "NIFTY Long Put" });
    expect(within(card).getByText("No longer valid - don't enter")).toBeInTheDocument();
    expect(within(card).queryByText(/Exit - the plan says close/)).not.toBeInTheDocument();
    expect(within(card).getByText("Large - if the price moves far")).toBeInTheDocument();
    expect(within(card).queryByText("₹8,09,268")).not.toBeInTheDocument();
  });
});
