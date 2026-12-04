import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import radarReducer from "../../src/features/radar/radarSlice";
import marketReducer from "../../src/features/market/marketSlice";
import authReducer from "../../src/features/auth/authSlice";
import type { OpportunityResponseDto, ScoredOpportunityDto } from "../../src/api/types";

const useGetOpportunityQuery = vi.fn();
vi.mock("../../src/api/opportunityApi", () => ({
  useGetOpportunityQuery: (...args: unknown[]) => useGetOpportunityQuery(...args),
  useChatAboutOpportunityMutation: () => [vi.fn(), { isLoading: false }] as const,
  useExplainOpportunityMutation: () => [vi.fn(), { isLoading: false }] as const,
}));

const openTrade = vi.fn();
const lockTrade = vi.fn();
const lockedTrades = { items: [] as unknown[] };
vi.mock("../../src/api/tradesApi", () => ({
  LOCKED_LOOKUP_ARGS: { filter: "ALL", pageSize: 100 },
  useGetLockedTradesQuery: () => ({ data: { items: lockedTrades.items, total: lockedTrades.items.length } }),
  useLockTradeMutation: () => [lockTrade, { isLoading: false }] as const,
  useOpenTradeMutation: () => [openTrade, { isLoading: false }] as const,
  useEnterTradeMutation: () => [vi.fn(), { isLoading: false }] as const,
  useArchiveTradeMutation: () => [vi.fn(), { isLoading: false }] as const,
}));

import { OpportunityDetailPage } from "../../src/pages/OpportunityDetailPage";
import { radarOpportunityDetailReceived, radarSymbolWatched } from "../../src/features/radar/radarSlice";

function makeScoredOpportunity(overrides: Partial<ScoredOpportunityDto> = {}): ScoredOpportunityDto {
  return {
    strategy: "BEAR_PUT_SPREAD",
    legs: [
      { action: "BUY", optionType: "PE", strike: 1800, expiry: "2026-09-25", instrumentKey: "a", symbol: "a", ltp: 40, bid: 39, ask: 41, volume: 100, oi: 500, lotSize: 300 },
      { action: "SELL", optionType: "PE", strike: 1750, expiry: "2026-09-25", instrumentKey: "b", symbol: "b", ltp: 20, bid: 19, ask: 21, volume: 100, oi: 500, lotSize: 300 },
    ],
    reason: "INFY is bearish.",
    payoff: { netPremium: -20, maxLoss: 6000, maxProfit: 9000, breakevens: [1780], riskRewardRatio: 1.5 },
    score: 78,
    scoreBreakdown: { regimeClarity: 15, liquidity: 12, ivPositioning: 8, vixAdjustment: 5, expirySweetSpot: 10, riskRewardScore: 12, eventRiskPenalty: 0, riskLevelAdjustment: 16 },
    eventRisk: null,
    status: "WATCH",
    ...overrides,
  };
}

function makeOpportunityResponse(overrides: Partial<OpportunityResponseDto> = {}): OpportunityResponseDto {
  return {
    underlyingSymbol: "INFY",
    regime: {
      sentiment: "BEARISH",
      condition: "TRENDING",
      computedAt: "2026-09-22T05:00:00.000Z",
      indicators: {
        ltp: 1800, dayOpen: 1790, dayHigh: 1810, dayLow: 1785, priceChangePercent: 0.5, dayRangePercent: 1.2,
        putCallRatio: 1.1, averageIv: 0.2, indiaVix: 13, totalOptionVolume: 1000, totalOptionOi: 2000, nearestExpiry: "2026-09-25T00:00:00.000Z",
      },
    },
    opportunities: [makeScoredOpportunity()],
    noOpportunityReason: null,
    ...overrides,
  };
}

function renderPage(liveDetail?: OpportunityResponseDto) {
  const store = configureStore({ reducer: { radar: radarReducer, market: marketReducer, auth: authReducer } });
  if (liveDetail) {
    store.dispatch(radarSymbolWatched(liveDetail.underlyingSymbol));
    store.dispatch(radarOpportunityDetailReceived(liveDetail));
  }

  const utils = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/opportunity/INFY/BEAR_PUT_SPREAD"]}>
        <Routes>
          <Route path="/opportunity/:symbol/:strategy" element={<OpportunityDetailPage />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
  return { store, ...utils };
}

beforeEach(() => {
  useGetOpportunityQuery.mockReset();
  useGetOpportunityQuery.mockReturnValue({ data: undefined, isLoading: false });
});

describe("OpportunityDetailPage - live per-symbol data", () => {
  it("renders the REST snapshot before any live frame has arrived, with no Live badge", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse(), isLoading: false });

    renderPage();

    expect(screen.getByRole("heading", { name: "INFY" })).toBeInTheDocument();
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
  });

  it("renders the live socket detail instead, once one has arrived for this symbol - and shows the Live badge", () => {
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ payoff: { netPremium: -1, maxLoss: 111, maxProfit: 222, breakevens: [1780], riskRewardRatio: 2 } })] }),
      isLoading: false,
    });
    const liveDetail = makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ payoff: { netPremium: -1, maxLoss: 9999, maxProfit: 8888, breakevens: [1780], riskRewardRatio: 2 } })] });

    renderPage(liveDetail);

    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getAllByText("₹9,999").length).toBeGreaterThan(0); // from the live frame, not the REST fallback's ₹111
    expect(screen.queryByText("₹111")).not.toBeInTheDocument();
  });

  it("ignores a live detail stored for a DIFFERENT symbol and falls back to REST", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse(), isLoading: false });
    const store = configureStore({ reducer: { radar: radarReducer, market: marketReducer, auth: authReducer } });
    store.dispatch(radarSymbolWatched("TCS"));
    store.dispatch(radarOpportunityDetailReceived(makeOpportunityResponse({ underlyingSymbol: "TCS" })));

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={["/opportunity/INFY/BEAR_PUT_SPREAD"]}>
          <Routes>
            <Route path="/opportunity/:symbol/:strategy" element={<OpportunityDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByRole("heading", { name: "INFY" })).toBeInTheDocument();
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
  });

  it("tells the socket (via Redux) which symbol to watch as soon as it mounts", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse(), isLoading: false });

    const { store } = renderPage();

    expect(store.getState().radar.watchedSymbol).toBe("INFY");
  });

  it("stops watching on unmount", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse(), isLoading: false });

    const { store, unmount } = renderPage();
    expect(store.getState().radar.watchedSymbol).toBe("INFY");

    unmount();

    expect(store.getState().radar.watchedSymbol).toBeNull();
  });

  it("says it couldn't load (and will retry) when there's neither REST nor live data", () => {
    useGetOpportunityQuery.mockReturnValue({ data: undefined, isLoading: false });

    renderPage();

    expect(screen.getByText(/Couldn't load INFY right now/i)).toBeInTheDocument();
  });
});

describe("OpportunityDetailPage - the opened setup stops qualifying", () => {
  it("never silently shows a DIFFERENT strategy; explains this one and links the ones that do qualify", () => {
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({
        opportunities: [makeScoredOpportunity({ strategy: "BEAR_CALL_SPREAD" })],
        rejectedStrategies: [{ strategy: "BEAR_PUT_SPREAD", reason: "Support 156.79 sits before the breakeven 156.02", code: "TARGET_BLOCKED" }],
        radarStatus: "READY",
        evaluatedAt: "2026-10-07T06:07:50.191Z",
      }),
      isLoading: false,
    });

    renderPage();

    expect(screen.getByRole("heading", { name: /INFY · Bear Put Spread isn't qualifying right now/i })).toBeInTheDocument();
    expect(screen.getByText(/Support 156.79 sits before the breakeven 156.02/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bear Call Spread" })).toHaveAttribute("href", "/opportunity/INFY/BEAR_CALL_SPREAD");
  });

  it("with nothing qualifying, gives the radar's no-trade reason and status", () => {
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({ opportunities: [], noOpportunityReason: "WIPRO is strongly bearish but no suitable option structure passes every check", radarStatus: "NO_TRADE" }),
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText(/no suitable option structure passes every check/)).toBeInTheDocument();
    expect(screen.getByText(/Radar status: No Trade/)).toBeInTheDocument();
    expect(screen.getByText(/reappears here automatically/)).toBeInTheDocument();
  });

  it("remembers when the setup last qualified after a live frame drops it", () => {
    useGetOpportunityQuery.mockReturnValue({ data: undefined, isLoading: false });
    const { store } = renderPage(makeOpportunityResponse({ evaluatedAt: "2026-10-07T06:07:40.000Z" }));
    expect(screen.getByRole("heading", { name: "INFY" })).toBeInTheDocument();

    act(() => {
      store.dispatch(radarOpportunityDetailReceived(makeOpportunityResponse({ opportunities: [], evaluatedAt: "2026-10-07T06:07:50.000Z" })));
    });

    expect(screen.getByText(/last qualified/)).toBeInTheDocument();
  });
});

describe("OpportunityDetailPage - advice & signal panels, worst cases", () => {
  const emptySignals = {
    direction: null,
    confirmations: [],
    conflicts: [],
    informational: [],
    conflictLevel: "LOW" as const,
    multiTimeframe: { short: null, larger: null, label: "NO_DATA" },
    sector: null,
    quality: { data: null, direction: null, oi: null, momentum: null, volume: null, volatility: null, marketConfirmation: null, sectorConfirmation: null },
    oi: { dominantState: null, read: null, migration: [], counts: false, note: "OI not validated - shown, not counted" },
    paused: { active: false, event: null },
    moveReason: null,
  };

  it("renders with every optional field empty / null without crashing", () => {
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({
        advice: { action: "NO_TRADE", headline: "Nothing clean", strategy: null, whyThis: [], whyNotOthers: [], keyRisks: [], invalidation: [], validUntil: null, disclaimer: "Not advice." },
        prediction: null,
        signals: emptySignals,
        decision: { decision: "NO_TRADE", reason: "No setup passed" },
      }),
      isLoading: false,
    });
    renderPage();
    expect(screen.getByText(/Nothing clean/)).toBeInTheDocument();
    expect(screen.getAllByText("None").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("No fast move")).toBeInTheDocument();
    expect(screen.getByText(/OI not validated/)).toBeInTheDocument();
    expect(screen.queryByText(/Paused - revalidating/)).not.toBeInTheDocument();
    expect(screen.queryByText("Recent news")).not.toBeInTheDocument();
  });

  it("an old backend with no advice/signals/decision still renders the page", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ advice: undefined, signals: undefined, decision: undefined }), isLoading: false });
    renderPage();
    expect(screen.getByRole("heading", { name: "INFY" })).toBeInTheDocument();
    expect(screen.queryByText("Signal evidence")).not.toBeInTheDocument();
  });

  it("paused by news: banner, headline as move cause, and the news list", () => {
    const headline = "INFY: Intimation of cyber incident";
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({
        signals: {
          ...emptySignals,
          conflictLevel: "HIGH",
          conflicts: ["market disagrees"],
          paused: { active: true, event: `News: ${headline}` },
          moveReason: `News: ${headline}`,
          news: [{ title: headline, link: "https://example.com/1", publishedAt: null, source: "rss", symbols: ["INFY"], seenAt: "2026-09-24T05:00:00.000Z" }],
        },
        decision: { decision: "REVALIDATING", reason: "High-impact event in progress" },
      }),
      isLoading: false,
    });
    renderPage();
    expect(screen.getByText("Paused - revalidating")).toBeInTheDocument();
    expect(screen.getByText("Recent news")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: headline })).toHaveAttribute("rel", "noreferrer");
    expect(screen.getByText("market disagrees")).toBeInTheDocument();
  });
});

describe("OpportunityDetailPage - rulebook card (§§44-59)", () => {
  const exitPlan = {
    kind: "DEBIT" as const,
    entryPerUnit: 20,
    targetPnl: 4500,
    targetValuePerUnit: 35,
    targetUnderlying: 1760,
    stopPnl: -3000,
    stopValuePerUnit: 10,
    timeStopAt: "2026-09-24T09:30:00.000Z",
    timeStopRule: "Exit if half the target isn't reached by the halfway point.",
    profitProtection: ["At 50% of the target, move the risk limit to breakeven."],
    maxProfit: 9000,
    maxLoss: 6000,
    note: "The target is a model exit, not the maximum profit.",
  };

  it("shows target, risk limit, time stop, qualitative confidence (no percentages), state and rejected codes", () => {
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({
        opportunities: [
          makeScoredOpportunity({
            recommendationState: "QUALIFIED",
            exitPlan,
            expiry: "2026-09-25",
            validUntil: "2026-09-24T07:00:00.000Z",
            confidenceLevels: { direction: "HIGH", volatility: "MEDIUM", execution: "LOW", overall: "MEDIUM" },
            stressTest: { scenarios: [{ name: "IV +20%", spotMovePercent: 0, ivShiftPercent: 20, pnl: -1200 }], worstPnl: -1200, worstScenario: "IV +20%" },
            expectedEdge: { expectedValue: 900, costs: 150, netEdge: 750, risk: 6000, edgePerRisk: 0.125, forecastVol: 0.18 },
            payoff: { netPremium: -20, maxLoss: 6000, maxProfit: 9000, breakevens: [1780], riskRewardRatio: 1.5, profitZones: [{ from: null, to: 1778.5 }], lossZones: [{ from: 1778.5, to: null }] },
          }),
        ],
        rejectedStrategies: [{ strategy: "BEAR_CALL_SPREAD", reason: "Short call not safely above resistance", code: "RESISTANCE_TOO_CLOSE" }],
        marketState: {
          state: "MILD_BEAR",
          overlays: [],
          trendState: "MILD_BEAR",
          trend: { trendScore: -0.3, adx: 22, rsi14: 42, sma50: null, sma200: null, swing: "LH_LL", components: [] },
          volatility: { iv: 0.2, rv: 0.18, ivRvRatio: 1.1, ivRank: 40, ivPercentile: 45, rankSource: "VIX", level: "NORMAL", pricing: "FAIR", impliedMovePercent: 2, expansionEvidence: [] },
          structure: { state: "RANGE_INTACT", detail: "Inside 1750-1820", support: 1750, resistance: 1820 },
          reasons: ["trend score -0.3"],
          blocked: null,
        },
      }),
      isLoading: false,
    });
    renderPage();
    expect(screen.getByText(/₹35 spread value/)).toBeInTheDocument();
    expect(screen.getByText(/₹10 \(/)).toBeInTheDocument();
    expect(screen.getByText("Stress test")).toBeInTheDocument();
    expect(screen.getByText(/12.5% of risk/)).toBeInTheDocument();
    expect(screen.getByText("below ₹1,778.5")).toBeInTheDocument();
    expect(screen.getByText("above ₹1,778.5")).toBeInTheDocument();
    expect(screen.getByText("RESISTANCE_TOO_CLOSE")).toBeInTheDocument();
    expect(screen.getByText(/Regime: Mild Bear/)).toBeInTheDocument();
    expect(screen.getByText("Model fit (ranking only)")).toBeInTheDocument();
    expect(screen.getAllByText(/confidence:/i).length).toBe(4);
    expect(screen.queryByText(/confidence \d+%/i)).not.toBeInTheDocument();
  });

  it("Lock trade sends the entry the user saw so a moved price is refused (ENTRY_MOVED)", async () => {
    lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "t1" }) });
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ recommendationState: "QUALIFIED", exitPlan })] }), isLoading: false });
    renderPage();
    screen.getByRole("button", { name: /Lock trade/ }).click();
    expect(lockTrade).toHaveBeenCalledWith({ symbol: "INFY", strategy: "BEAR_PUT_SPREAD", lots: 1, expectedEntryPerUnit: 20, expectedLegs: makeScoredOpportunity().legs.map(({ action, optionType, strike, expiry }) => ({ action, optionType, strike, expiry })) });
    expect(openTrade).not.toHaveBeenCalled();
  });

  it("Buy records an entered trade at the current price, not just an idea", async () => {
    lockTrade.mockClear();
    lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "t1" }) });
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ recommendationState: "QUALIFIED", exitPlan })] }), isLoading: false });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /^Buy$/ }));
    const dialog = screen.getByRole("dialog", { name: "Buy INFY" });
    expect(within(dialog).getByRole("radio", { name: /At the current price/ })).toBeChecked();
    await userEvent.click(within(dialog).getByRole("button", { name: "Add to holdings" }));
    expect(lockTrade).toHaveBeenCalledWith(expect.objectContaining({ symbol: "INFY", strategy: "BEAR_PUT_SPREAD", lots: 1, entered: true, fills: undefined, expectedEntryPerUnit: 20 }));
    expect(await screen.findByText("Added to your holdings")).toBeInTheDocument();
  });

  it("Buy at a different price sends the user's price for each leg", async () => {
    lockTrade.mockClear();
    lockTrade.mockReturnValue({ unwrap: () => Promise.resolve({ id: "t1" }) });
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ recommendationState: "QUALIFIED", exitPlan })] }), isLoading: false });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /^Buy$/ }));
    const dialog = screen.getByRole("dialog", { name: "Buy INFY" });
    await userEvent.click(within(dialog).getByRole("radio", { name: /At a different price/ }));
    const inputs = within(dialog).getAllByRole("textbox", { name: /^Price for/ });
    for (const [i, input] of inputs.entries()) {
      await userEvent.clear(input);
      await userEvent.type(input, String(30 + i));
    }
    await userEvent.click(within(dialog).getByRole("button", { name: "Add to holdings" }));
    expect(lockTrade).toHaveBeenCalledWith(expect.objectContaining({ entered: true, fills: inputs.map((_, index) => ({ index, price: 30 + index })) }));
  });

  it("an already-locked structure shows Locked with a link, not a second Lock button", () => {
    lockedTrades.items = [{ id: "t9", underlyingSymbol: "INFY", strategy: "BEAR_PUT_SPREAD", monitorStatus: "MONITORING", tradeState: "IDEA", legs: makeScoredOpportunity().legs }];
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ recommendationState: "QUALIFIED", exitPlan })] }), isLoading: false });
    renderPage();
    expect(screen.getByRole("link", { name: /Locked - view monitoring/ })).toHaveAttribute("href", "/trades/t9");
    expect(screen.queryByRole("button", { name: /^Lock trade/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Unlock/ })).toBeInTheDocument();
    lockedTrades.items = [];
  });

  it("the track button is disabled when the setup isn't qualified or watchable", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [makeScoredOpportunity({ recommendationState: "WAIT_CONFIRMATION", exitPlan })] }), isLoading: false });
    renderPage();
    expect(screen.getByRole("button", { name: /Lock trade/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Buy$/ })).toBeDisabled();
  });
});

describe("OpportunityDetailPage - hidden by the user's own preferences", () => {
  it("says so and links to Settings to change it", () => {
    useGetOpportunityQuery.mockReturnValue({
      data: makeOpportunityResponse({
        opportunities: [],
        rejectedStrategies: [{ strategy: "BEAR_PUT_SPREAD", reason: "Not in your preferred strategies", code: "USER_PREFERENCE" }],
        radarStatus: "NO_TRADE",
      }),
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText(/Not in your preferred strategies/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /change your preferred strategies in Settings/i })).toHaveAttribute("href", "/preferences");
  });
});

describe("OpportunityDetailPage - /best from a stock's radar row", () => {
  function renderBest() {
    const store = configureStore({ reducer: { radar: radarReducer, market: marketReducer, auth: authReducer } });
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={["/opportunity/INFY/best"]}>
          <Routes>
            <Route path="/opportunity/:symbol/:strategy" element={<OpportunityDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
  }

  it("shows the stock's current best setup", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse(), isLoading: false });
    renderBest();
    expect(screen.getByRole("heading", { name: "INFY" })).toBeInTheDocument();
  });

  it("with nothing qualifying, says the stock has no suitable strategy and why", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [], noOpportunityReason: "IV too expensive for an outright option" }), isLoading: false });
    renderBest();
    expect(screen.getByRole("heading", { name: /INFY has no suitable strategy right now/ })).toBeInTheDocument();
    expect(screen.getByText(/IV too expensive for an outright option/)).toBeInTheDocument();
  });
});

describe("OpportunityDetailPage - cash stock setup", () => {
  const short = { strategy: "CASH_EQUITY_SHORT", status: "READY", reason: "breakdown below support", entryTrigger: null, entryPrice: 1800, stopLoss: 1830, target1: 1740, target2: 1710, riskPerShare: 30, riskReward: 2, shares: 25, capitalRequired: 45000, maxLoss: 750, invalidation: "Close above 1,830", keyRisks: [] };
  it("a cash short says it is intraday only, and how to place it with its stop", () => {
    useGetOpportunityQuery.mockReturnValue({ data: makeOpportunityResponse({ opportunities: [], noOpportunityReason: "No options setup", equitySetup: short as never }), isLoading: false, isFetching: false });
    renderPage();
    expect(screen.getByRole("note")).toHaveTextContent("Intraday only. A short sale in the cash market must be bought back the same day - cover by 15:15 IST");
    const ticket = screen.getByRole("region", { name: "How to place it" });
    expect(ticket).toHaveTextContent("SELL 25 INFY shares (intraday / MIS) - limit ₹1,800");
    expect(ticket).toHaveTextContent("Place a stop-loss order to BUY 25 at ₹1,830 as soon as it fills");
  });
});
