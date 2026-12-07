import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import { baseApi } from "../../src/api/baseApi";
import authReducer from "../../src/features/auth/authSlice";
import marketReducer from "../../src/features/market/marketSlice";
import radarReducer from "../../src/features/radar/radarSlice";
import localSettingsReducer from "../../src/features/settings/localSettingsSlice";
import type { LockedTradeDto, RadarSummaryDto, RankedOpportunityDto, WatchlistItemDto } from "../../src/api/types";

const { state, archive, follow } = vi.hoisted(() => ({ state: { trades: [] as unknown[], watchlist: [] as unknown[], summary: undefined as unknown }, archive: vi.fn(), follow: vi.fn() }));
const list = () => ({ data: { items: state.trades, total: state.trades.length, page: 1, pageSize: 100, monitor: { lastPassAt: null, durationMs: null, intervalMs: 15000 } }, isLoading: false, isError: false, isFetching: false });
vi.mock("../../src/api/tradesApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGetLockedTradesQuery: () => list(),
  useGetPnlDashboardQuery: () => ({ data: { realized: { total: 900 } } }),
  useArchiveTradeMutation: () => [archive, { isLoading: false }] as const,
}));
vi.mock("../../src/api/watchlistApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGetWatchlistQuery: () => ({ data: state.watchlist, isLoading: false, isError: false }),
  useAddToWatchlistMutation: () => [follow, { isLoading: false }] as const,
}));
const { radarSelection, saveRadarSelection, useGetPastOpportunitiesQuery } = vi.hoisted(() => {
  const radarSelection = {
    current: { mode: "ALL", instrumentKeys: [] as string[], symbols: [] as string[], updatedAt: null as string | null },
    universe: [] as Array<{ instrumentKey: string; symbol: string; name: string; kind: "INDEX" | "STOCK" }>,
  };
  const saveRadarSelection = vi.fn((next: { mode: string; instrumentKeys: string[] }) => {
    radarSelection.current = { ...radarSelection.current, ...next, symbols: next.instrumentKeys.map((key) => radarSelection.universe.find((item) => item.instrumentKey === key)?.symbol ?? key) };
    return { unwrap: () => Promise.resolve(radarSelection.current) };
  });
  const useGetPastOpportunitiesQuery = vi.fn((..._args: unknown[]) => ({ data: undefined as unknown, isFetching: false, isError: false, refetch: vi.fn() }));
  return { radarSelection, saveRadarSelection, useGetPastOpportunitiesQuery };
});
vi.mock("../../src/api/radarApi", () => ({
  // Auto-trade signals panel (Radar page): not under test here - render nothing.
  useGetAutoSignalsQuery: () => ({ data: undefined, isLoading: false, isError: true }),
  useGetRadarTopOpportunitiesQuery: () => ({ data: state.summary, isLoading: false, isFetching: false }),
  useGetRadarHistoryQuery: () => ({ data: undefined }),

  // The viewer's stock selection - ALL unless a test sets radarSelection.
  useGetRadarSelectionQuery: () => ({ data: radarSelection.current, isLoading: false, isError: false }),
  useGetRadarUniverseQuery: () => ({ data: radarSelection.universe, isLoading: false }),
  useSaveRadarSelectionMutation: () => [saveRadarSelection, { isLoading: false, isError: false }] as const,
  useGetPastOpportunitiesQuery: (...args: unknown[]) => useGetPastOpportunitiesQuery(...args),
}));

import { HoldingsPage } from "../../src/pages/HoldingsPage";
import { RadarPage } from "../../src/pages/RadarPage";
import { PositionsOverview } from "../../src/components/PositionsOverview";
import { holdingTotals } from "../../src/features/lockedTrades/holdings";

const LEGS = [
  { action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27", instrumentKey: "a", symbol: "a", ltp: 140, bid: 139, ask: 141, volume: 1, oi: 1, lotSize: 75, entryPrice: 141 },
  { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27", instrumentKey: "b", symbol: "b", ltp: 75, bid: 74, ask: 76, volume: 1, oi: 1, lotSize: 75, entryPrice: 74 },
] as LockedTradeDto["legs"];

function trade(overrides: Partial<LockedTradeDto> = {}): LockedTradeDto {
  return {
    id: "t1", underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", expiry: "2026-10-27", nearestExpiry: "2026-10-27", lots: 1, exitedLots: 0, lotSize: 75, legs: LEGS,
    entryNetPerUnit: -67, maxLoss: 5000, maxProfit: 10000, exitPlan: { kind: "DEBIT", entryPerUnit: 67, targetPnl: 4000, stopPnl: -2400 } as never, invalidationLevels: null,
    tradeState: "ENTERED", monitorStatus: "MONITORING", status: "ACTIVE", paused: false, snapshot: null, current: null,
    pnl: { value: 1200, kind: "ESTIMATED", asOf: new Date().toISOString(), note: "Estimated." },
    realizedPnl: null, chargesEstimate: 60, peakPnl: 1200, peakAt: null, troughPnl: 0, troughAt: null, targetReachedAt: null,
    verification: "UNVERIFIED", verifiedAt: null, verificationNote: null, enteredAt: null, entryFills: null, exits: [], outcome: null, expiryOutcome: null, missedProfitEstimate: null,
    alertRules: null, effectiveRules: { targetPnl: 4000, stopPnl: -2400, protectArmPnl: 2000, giveBackPercent: 40, lossAlertPnl: -1800, expiryReminderHours: [48] },
    dataStale: false, lastQuoteAt: new Date().toISOString(), lockedAt: "2026-10-12T05:00:00.000Z", closedAt: null, closeReason: null, updatedAt: new Date().toISOString(),
    pendingAlerts: 0, pendingSeverity: null, lockKind: "STRATEGY", sourceStrategy: null, recommendation: "HOLD",
    ...overrides,
  };
}

const idea = (overrides: Partial<LockedTradeDto> = {}) => trade({ id: "i1", underlyingSymbol: "TCS", tradeState: "IDEA", pnl: { value: 300, kind: "SIMULATED", asOf: null, note: "Simulated." }, ...overrides });

function opportunity(symbol: string): RankedOpportunityDto {
  return {
    rank: 1, underlyingSymbol: symbol, strategy: "BULL_CALL_SPREAD", strategyLabel: "Bull Call Spread", status: "READY", confidenceScore: 84, riskClass: "MODERATE", spotPrice: 24750,
    netPremium: -65, maxLoss: 3250, maxProfit: 6750, riskRewardRatio: 2.08, breakevens: [24865], legs: LEGS, netGreeks: { delta: 0.4, gamma: 0.002, theta: -5, vega: 8 }, probabilityOfProfit: 55,
    reason: "fits", marketEvidence: { regimeCondition: "TRENDING", regimeSentiment: "BULLISH", indiaVix: 13.8, putCallRatio: 1.05, averageIv: 0.14, eventRisk: null },
    scoreBreakdown: { regimeClarity: 20, liquidity: 18, ivPositioning: 10, vixAdjustment: 8, expirySweetSpot: 10, riskRewardScore: 10, eventRiskPenalty: 0, riskLevelAdjustment: 10 },
    lastRecalculated: new Date().toISOString(),
  };
}

function summary(symbols: string[]): RadarSummaryDto {
  return {
    marketMode: { sentiment: "BULLISH", condition: "TRENDING", description: "" }, indiaVix: null, majorEventRisk: { active: false, name: null, riskLevel: null, warning: null },
    optionsEnvironment: "MODERATE_VOLATILITY", trackedUnderlyingsCount: symbols.length, totalOpportunitiesFound: symbols.length, topOpportunities: symbols.map(opportunity), lastRecalculated: new Date().toISOString(),
  } as RadarSummaryDto;
}

function renderWithStore(ui: React.ReactNode) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, market: marketReducer, radar: radarReducer, localSettings: localSettingsReducer },
    preloadedState: {
      auth: { isAuthenticated: true, user: null, riskAcknowledged: true },
      localSettings: { preferredMarkets: [], minConfidence: 0, maxRisk: "HIGH", notifications: { readyOpportunity: true, statusChanged: true, confidenceDropped: true, highEventRisk: true } },
    } as never,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
  return render(<Provider store={store}><MemoryRouter>{ui}</MemoryRouter></Provider>);
}

beforeEach(() => {
  state.trades = [];
  state.watchlist = [];
  state.summary = undefined;
});

describe("holdingTotals", () => {
  it("adds up estimated P&L of open positions only, and says when the risk is uncapped", () => {
    const totals = holdingTotals([trade(), trade({ id: "t2", pnl: { value: null, kind: null, asOf: null, note: "" } }), idea(), trade({ id: "t3", monitorStatus: "CLOSED" })]);
    expect(totals).toMatchObject({ count: 2, pnl: 1200, unpriced: 1, maxLoss: 10_000, paid: 2 * 67 * 75, received: 0 });
    expect(holdingTotals([trade({ maxLoss: null })]).maxLoss).toBeNull();
  });
});

describe("HoldingsPage", () => {
  it("lists bought positions with their totals, never locked ideas", () => {
    state.trades = [trade(), idea()];
    renderWithStore(<HoldingsPage />);
    expect(screen.getByRole("region", { name: "NIFTY Bull Call Spread" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "TCS Bull Call Spread" })).not.toBeInTheDocument();
    const summaryStrip = screen.getByLabelText("Holdings summary");
    expect(within(summaryStrip).getByText("+₹1,200")).toBeInTheDocument();
    expect(within(summaryStrip).getByText("+₹900")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exit" })).toBeInTheDocument();
  });

  it("after the close it shows the last session's P&L, labelled as such - not 'Not available'", () => {
    state.trades = [trade({ pnl: { value: 1661, kind: "ESTIMATED", asOf: null, note: "Estimated at bid/ask at the last close - market closed, re-valued at the open.", atClose: true, pnlNetExecutable: 1601 } })];
    renderWithStore(<HoldingsPage />);
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    // Leads with what closing would give (after charges), not the mid figure.
    expect(within(card).getByText(/If you close now · at last close/)).toBeInTheDocument();
    expect(within(card).getAllByText("+₹1,601").length).toBeGreaterThan(0);
    expect(within(card).queryByText("Not available")).not.toBeInTheDocument();
    expect(within(screen.getByLabelText("Holdings summary")).getByText("P&L at last close (estimated)")).toBeInTheDocument();
  });

  it("one P&L leads, and the market move, spread and charges under it add up to it - no competing figures", () => {
    // A fresh spread: market move at mid -₹215, then the exit spread and charges -> -₹469 closing now.
    state.trades = [trade({
      pnl: { value: -215, kind: "ESTIMATED", asOf: new Date().toISOString(), note: "", pnlMid: -215, pnlNetExecutable: -469, costs: { entrySpread: null, exitSpread: 127, charges: 127, total: 254 } },
      current: { reasons: ["Estimated P&L -₹342 (-₹342 closing now at bid/ask, before charges) - conditions unchanged"] } as never,
    })];
    renderWithStore(<HoldingsPage />);
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).getByText("If you close now")).toBeInTheDocument();
    const sum = within(card).getByLabelText("How the P&L adds up");
    expect(within(sum).getByText("Market move")).toBeInTheDocument();
    expect(within(sum).getByText("-₹215")).toBeInTheDocument();
    expect(within(sum).getByText("Exit spread")).toBeInTheDocument();
    expect(within(sum).getByText("Charges")).toBeInTheDocument();
    expect(within(sum).getByText("-₹469")).toBeInTheDocument();
    expect(within(sum).getByText(/cost of getting in and out/)).toBeInTheDocument();
    // Judged against its own plan (stop -₹2,400), not against ₹0.
    expect(within(card).getByText("20% of the way to the stop-loss - an early, small move; the plan holds until the stop or target.")).toBeInTheDocument();
    // The monitor's own (older, different-basis) P&L is dropped from the status line.
    expect(within(card).queryByText(/₹342/)).not.toBeInTheDocument();
    expect(within(card).getByText("Conditions unchanged since entry - holding to plan.")).toBeInTheDocument();
    // The summary tile uses the same close-now figure.
    expect(within(screen.getByLabelText("Holdings summary")).getByText("-₹469")).toBeInTheDocument();
  });

  it("a new position that has only paid its spread shows it grey as the entry cost - not as a red loss", () => {
    // Spread at lock (2 + 2) x 75 = ₹300, plus ₹127 charges = ₹427 to get in and out; closing now gives -₹380.
    state.trades = [trade({
      snapshot: { legs: LEGS, entry: { entryPerUnit: 67 } } as never,
      pnl: { value: -150, kind: "ESTIMATED", asOf: new Date().toISOString(), note: "", pnlMid: -150, pnlNetExecutable: -380, costs: { entrySpread: null, exitSpread: 103, charges: 127, total: 230 } },
    })];
    renderWithStore(<HoldingsPage />);
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).getByText("entry cost (~₹427) · not a loss")).toBeInTheDocument();
    expect(within(card).getByText("Just the entry cost so far - the market hasn't moved against you. It turns red only if it does.")).toBeInTheDocument();
    expect(within(card).queryByText(/of the way to the stop-loss/)).not.toBeInTheDocument();
    const headline = within(card).getAllByText("-₹380")[0];
    expect(headline.className).not.toMatch(/rose/);
    expect(within(screen.getByLabelText("Holdings summary")).getByText("entry cost (spread & charges) - the market hasn't moved against you")).toBeInTheDocument();
  });

  it("once the market has moved against it beyond the entry cost, it is a loss again", () => {
    state.trades = [trade({
      snapshot: { legs: LEGS, entry: { entryPerUnit: 67 } } as never,
      pnl: { value: -900, kind: "ESTIMATED", asOf: new Date().toISOString(), note: "", pnlMid: -900, pnlNetExecutable: -1130, costs: { entrySpread: null, exitSpread: 103, charges: 127, total: 230 } },
    })];
    renderWithStore(<HoldingsPage />);
    const card = screen.getByRole("region", { name: "NIFTY Bull Call Spread" });
    expect(within(card).queryByText(/not a loss/)).not.toBeInTheDocument();
    expect(within(card).getAllByText("-₹1,130")[0].className).toMatch(/rose/);
  });

  it("carries the promise it was bought on - expected profit and holding period - and how far into it you are", () => {
    const enteredAt = new Date(Date.now() - 12 * 60_000).toISOString();
    const timeStopAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    state.trades = [trade({
      enteredAt,
      snapshot: { expectedEdge: { netEdge: 916, edgePerRisk: 0.09 }, entry: { entryPerUnit: 67 } } as never,
      exitPlan: { kind: "DEBIT", entryPerUnit: 67, targetPnl: 4000, stopPnl: -2400, timeStopAt, holding: { model: "SWING", label: "Next 7 days" } } as never,
    })];
    renderWithStore(<HoldingsPage />);
    const plan = within(screen.getByRole("region", { name: "NIFTY Bull Call Spread" })).getByLabelText("The plan you bought");
    expect(plan.textContent).toContain("Bought for an expected +₹916 after costs over next 7 days - an average, not every trade.");
    expect(plan.textContent).toMatch(/Held 12 min of a plan that runs to .+ \(0%\)\. Judge it at its target, its stop-loss or the plan's end - not in the first minutes\./);
  });

  it("explains how to add one when there are none", () => {
    renderWithStore(<HoldingsPage />);
    expect(screen.getByText("No holdings yet.")).toBeInTheDocument();
  });
});

describe("PositionsOverview (dashboard)", () => {
  it("shows holdings and locked ideas side by side, with the watchlist count", () => {
    state.trades = [trade(), idea()];
    state.watchlist = [{ id: "w1", underlyingSymbol: "INFY" }, { id: "w2", underlyingSymbol: "SBIN" }] as WatchlistItemDto[];
    renderWithStore(<PositionsOverview />);
    const held = screen.getByRole("region", { name: "Current holdings" });
    expect(within(held).getAllByText("+₹1,200")).toHaveLength(2); // the headline total and NIFTY's row
    expect(within(held).getByText("NIFTY")).toBeInTheDocument();
    const locked = screen.getByRole("region", { name: "Watchlist" });
    expect(within(locked).getByText("3 watching")).toBeInTheDocument();
    expect(within(locked).getByText("TCS")).toBeInTheDocument();
  });
});

describe("Radar scopes", () => {
  it("the Radar has no Watchlist / Holdings tabs - each row still shows its watchlist and holding state", () => {
    state.summary = summary(["NIFTY", "TCS", "SBIN"]);
    state.trades = [trade(), idea()];
    state.watchlist = [{ id: "w1", underlyingSymbol: "INFY" }] as WatchlistItemDto[];
    renderWithStore(<RadarPage />);
    const table = () => screen.getByRole("table");
    // Every scanned stock stays in the one table; the sidebar's Watchlist and Holdings pages are where those live.
    for (const symbol of ["NIFTY", "TCS", "SBIN"]) expect(within(table()).getByText(symbol)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Watchlist/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Holdings/ })).not.toBeInTheDocument();
    expect(within(table()).getByRole("button", { name: "Remove TCS from watchlist" })).toHaveAttribute("aria-pressed", "true");
    expect(within(table()).getByRole("link", { name: /NIFTY BULL_CALL_SPREAD is in your holdings/ })).toHaveAttribute("href", "/trades/t1");
  });

  it("one star for every row: pressing a filled one removes the locked setup, an empty one on a stock follows it", async () => {
    archive.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) });
    follow.mockReset().mockReturnValue({ unwrap: () => Promise.resolve({}) });
    state.summary = { ...summary(["TCS"]), symbolDecisions: [{ underlyingSymbol: "INFY", reason: "range too tight", noTradeCodes: [] }] };
    state.trades = [idea()];
    renderWithStore(<RadarPage />);
    await userEvent.click(screen.getByRole("button", { name: "Remove TCS from watchlist" }));
    expect(archive).toHaveBeenCalledWith({ id: "i1", reason: "Removed from watchlist" });
    await userEvent.click(screen.getByRole("button", { name: "Add INFY to watchlist" }));
    expect(follow).toHaveBeenCalledWith({ symbol: "INFY" });
  });

  it("each setup row has a watch star and a buy cart that opens the price choice", async () => {
    state.summary = summary(["SBIN"]);
    renderWithStore(<RadarPage />);
    expect(screen.getByRole("button", { name: "Watch SBIN BULL_CALL_SPREAD" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Buy SBIN BULL_CALL_SPREAD" }));
    const dialog = screen.getByRole("dialog", { name: "Buy SBIN" });
    expect(within(dialog).getByRole("radio", { name: /At the current price/ })).toBeChecked();
    expect(within(dialog).getByText(/BUY 25,000 CE at 141/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("radio", { name: /At a different price/ }));
    expect(within(dialog).getAllByRole("textbox", { name: /^Price for/ })).toHaveLength(2);
  });

  it("buying a setup that isn't Ready says why and needs a confirmation", async () => {
    state.summary = { ...summary([]), topOpportunities: [{ ...opportunity("SBIN"), status: "WATCH", recommendationState: "WATCH", heldBack: ["High signal conflict"] }] };
    renderWithStore(<RadarPage />);
    await userEvent.click(screen.getByRole("button", { name: "Buy SBIN BULL_CALL_SPREAD" }));
    const dialog = screen.getByRole("dialog", { name: "Buy SBIN" });
    expect(within(dialog).getByText(/not Ready - it hasn't passed every entry check \(High signal conflict\)/)).toBeInTheDocument();
    const add = within(dialog).getByRole("button", { name: "Add to holdings" });
    expect(add).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /I placed it anyway/ }));
    expect(add).toBeEnabled();
  });

  it("each stock shows the setup the server holds steady, not whichever edged ahead this tick", () => {
    const bull = { ...opportunity("SBIN"), strategy: "BULL_CALL_SPREAD" as const, expectedEdge: { netEdge: 100, edgePerRisk: 0.1 } as never, symbolLead: true };
    const bear = { ...opportunity("SBIN"), strategy: "BEAR_PUT_SPREAD" as const, strategyLabel: "Bear Put Spread", expectedEdge: { netEdge: 120, edgePerRisk: 0.12 } as never };
    state.summary = { ...summary([]), topOpportunities: [bear, bull] };
    renderWithStore(<RadarPage />);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "Bull Call Spread" })).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "Bear Put Spread" })).not.toBeInTheDocument();
  });
});
