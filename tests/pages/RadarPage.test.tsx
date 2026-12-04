import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import { baseApi } from "../../src/api/baseApi";
import authReducer from "../../src/features/auth/authSlice";
import marketReducer from "../../src/features/market/marketSlice";
import radarReducer from "../../src/features/radar/radarSlice";
import localSettingsReducer, { type LocalSettingsState } from "../../src/features/settings/localSettingsSlice";
import type { RankedOpportunityDto, RadarSummaryDto } from "../../src/api/types";

// RadarPage only needs the query result, not a real network call - mocking
// the hook keeps this a fast, deterministic unit test of the page's own
// filtering/pagination/empty-state logic (the part that's easy to silently
// break) rather than an end-to-end test of RTK Query itself.
const useGetRadarTopOpportunitiesQuery = vi.fn();
const useGetRadarHistoryQuery = vi.fn(() => ({ data: undefined, isLoading: false, isError: false }));
const { radarSelection, saveRadarSelection, useGetPastOpportunitiesQuery, useGetRadarUniverseQuery } = vi.hoisted(() => {
  const radarSelection = {
    current: { mode: "ALL", instrumentKeys: [] as string[], symbols: [] as string[], updatedAt: null as string | null },
    universe: [] as Array<{ instrumentKey: string; symbol: string; name: string; kind: "INDEX" | "STOCK" }>,
  };
  const saveRadarSelection = vi.fn((next: { mode: string; instrumentKeys: string[] }) => {
    radarSelection.current = { ...radarSelection.current, ...next, symbols: next.instrumentKeys.map((key) => radarSelection.universe.find((item) => item.instrumentKey === key)?.symbol ?? key) };
    return { unwrap: () => Promise.resolve(radarSelection.current) };
  });
  const useGetPastOpportunitiesQuery = vi.fn((..._args: unknown[]) => ({ data: undefined as unknown, isFetching: false, isError: false, refetch: vi.fn() }));
  // The Radar must never load the tracked-stock list - only the Configurations picker does.
  const useGetRadarUniverseQuery = vi.fn(() => ({ data: radarSelection.universe, isLoading: false }));
  return { radarSelection, saveRadarSelection, useGetPastOpportunitiesQuery, useGetRadarUniverseQuery };
});
vi.mock("../../src/api/radarApi", () => ({
  // Auto-trade signals panel (Radar page): not under test here - render nothing.
  useGetAutoSignalsQuery: () => ({ data: undefined, isLoading: false, isError: true }),
  useGetRadarTopOpportunitiesQuery: (...args: unknown[]) => useGetRadarTopOpportunitiesQuery(...args),
  useGetRadarHistoryQuery: (...args: unknown[]) => useGetRadarHistoryQuery(...(args as [])),

  // The viewer's stock selection - ALL unless a test sets radarSelection.
  useGetRadarSelectionQuery: () => ({ data: radarSelection.current, isLoading: false, isError: false }),
  useGetRadarUniverseQuery,
  useSaveRadarSelectionMutation: () => [saveRadarSelection, { isLoading: false, isError: false }] as const,
  useGetPastOpportunitiesQuery: (...args: unknown[]) => useGetPastOpportunitiesQuery(...args),
}));

import { RadarPage } from "../../src/pages/RadarPage";

// Filters, page size and the no-setup toggle are remembered per browser; the selection is per user - reset both.
beforeEach(() => {
  localStorage.clear();
  radarSelection.current = { mode: "ALL", instrumentKeys: [], symbols: [], updatedAt: null };
  radarSelection.universe = [];
  saveRadarSelection.mockClear();
  useGetRadarUniverseQuery.mockClear();
});

/** Opens a column's filter dropdown. */
async function openFilter(column: string) {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^Filter ${column}`) }));
  return within(screen.getByRole("dialog", { name: `Filter ${column}` }));
}

function makeOpportunity(overrides: Partial<RankedOpportunityDto> = {}): RankedOpportunityDto {
  return {
    rank: 1,
    underlyingSymbol: "NIFTY",
    strategy: "BULL_CALL_SPREAD",
    strategyLabel: "Bull Call Spread",
    status: "READY",
    confidenceScore: 84,
    riskClass: "MODERATE",
    spotPrice: 24750,
    netPremium: -65,
    maxLoss: 3250,
    maxProfit: 6750,
    riskRewardRatio: 2.08,
    breakevens: [24865],
    legs: [],
    netGreeks: { delta: 0.4, gamma: 0.002, theta: -5, vega: 8 },
    probabilityOfProfit: 55,
    reason: "NIFTY is trending and bullish - a Bull Call Spread fits this setup.",
    marketEvidence: {
      regimeCondition: "TRENDING",
      regimeSentiment: "BULLISH",
      indiaVix: 13.8,
      putCallRatio: 1.05,
      averageIv: 0.14,
      eventRisk: null,
    },
    scoreBreakdown: {
      regimeClarity: 20,
      liquidity: 18,
      ivPositioning: 10,
      vixAdjustment: 8,
      expirySweetSpot: 10,
      riskRewardScore: 10,
      eventRiskPenalty: 0,
      riskLevelAdjustment: 10,
    },
    lastRecalculated: "2026-09-16T05:00:00.000Z",
    ...overrides,
  };
}

function makeSummary(topOpportunities: RankedOpportunityDto[]): RadarSummaryDto {
  return {
    marketMode: { sentiment: "BULLISH", condition: "TRENDING", description: "Market is trending with bullish sentiment" },
    indiaVix: null,
    majorEventRisk: { active: false, name: null, riskLevel: null, warning: null },
    optionsEnvironment: "MODERATE_VOLATILITY",
    trackedUnderlyingsCount: 8,
    totalOpportunitiesFound: topOpportunities.length,
    topOpportunities,
    lastRecalculated: "2026-09-16T05:00:00.000Z",
  };
}

function renderRadarPage(localSettings?: Partial<LocalSettingsState>, liveSummary?: RadarSummaryDto) {
  const store = configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      auth: authReducer,
      market: marketReducer,
      radar: radarReducer,
      localSettings: localSettingsReducer,
    },
    preloadedState: {
      localSettings: {
        preferredMarkets: ["NIFTY", "BANKNIFTY", "FINNIFTY", "STOCKS"],
        minConfidence: 0,
        maxRisk: "HIGH",
        notifications: { readyOpportunity: true, statusChanged: true, confidenceDropped: true, highEventRisk: true },
        ...localSettings,
      },
      // undefined -> radarReducer's own initial state (summary: null, i.e.
      // "no live frame yet, fall back to the mocked REST result").
      ...(liveSummary ? { radar: { connected: true, alerts: [], summary: liveSummary } } : {}),
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });

  return render(
    <Provider store={store}>
      <MemoryRouter>
        <RadarPage />
      </MemoryRouter>
    </Provider>
  );
}

describe("RadarPage", () => {
  beforeEach(() => {
    useGetRadarTopOpportunitiesQuery.mockReset();
  });

  it("shows a loading state while the scan is in flight", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: undefined, isLoading: true, isFetching: true });
    renderRadarPage();

    expect(screen.getByText(/scanning every tracked underlying/i)).toBeInTheDocument();
  });

  it("for a manual trader the page opens on 'What to buy now' - the research counters and stock list come after it", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY" })]), isLoading: false, isFetching: false });
    renderRadarPage();
    expect(screen.getByRole("heading", { level: 1, name: "Options Radar" })).toBeInTheDocument();
    const buy = screen.getByRole("region", { name: "What to buy now" });
    const counters = screen.getByText("Research ideas");
    // DOCUMENT_POSITION_FOLLOWING: the research counters come after the buy section.
    expect(buy.compareDocumentPosition(counters) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the strategy list is research: no 'Ready', no quick Buy, and the counters say research - buy signals live in What to buy now", () => {
    const summary = makeSummary([
      makeOpportunity({ underlyingSymbol: "NIFTY", confidenceScore: 89, status: "READY", recommendationState: "QUALIFIED" }),
      makeOpportunity({ underlyingSymbol: "BANKNIFTY", strategy: "IRON_CONDOR", confidenceScore: 72, status: "WATCH" }),
    ]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });
    renderRadarPage();

    // The spotlight is a research idea (strong or not), never a "signal".
    expect(screen.getByText(/^(Top research idea|No strong research idea right now)$/)).toBeInTheDocument();
    expect(screen.queryByText(/Top signal right now|No strong setup right now/)).not.toBeInTheDocument();
    // A qualified setup reads as an idea, never "Ready" (which sounds like "buy now").
    expect(screen.getAllByText(/^(Strong idea|Idea · Low grade)$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Ready( · Low grade)?$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Buy/ })).not.toBeInTheDocument();
    expect(screen.getByText("Research ideas")).toBeInTheDocument();
    expect(screen.queryByText("Setups now")).not.toBeInTheDocument();
    expect(screen.queryByText("Actionable")).not.toBeInTheDocument();
  });

  it("renders the top signal spotlight and the ranked table for qualifying opportunities", () => {
    const summary = makeSummary([
      makeOpportunity({ underlyingSymbol: "NIFTY", confidenceScore: 89, status: "READY" }),
      makeOpportunity({ underlyingSymbol: "BANKNIFTY", strategy: "IRON_CONDOR", confidenceScore: 72, status: "WATCH" }),
    ]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });

    renderRadarPage();

    // Spotlight shows the highest-scoring opportunity.
    expect(screen.getByRole("heading", { name: "NIFTY" })).toBeInTheDocument();
    // Model fit is shown as a ranking aid, not as the headline number.
    expect(screen.getAllByText("Model fit 89 · ranking only").length).toBeGreaterThan(0);

    const rows = screen.getAllByRole("row").slice(1); // drop header row
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("NIFTY")).toBeInTheDocument();
    expect(within(rows[1]).getByText("BANKNIFTY")).toBeInTheDocument();
  });

  it("collapses multiple strategies for the same underlying down to its best-scoring one", () => {
    const summary = makeSummary([
      makeOpportunity({ underlyingSymbol: "NIFTY", strategy: "BULL_CALL_SPREAD", confidenceScore: 60 }),
      makeOpportunity({ underlyingSymbol: "NIFTY", strategy: "LONG_CALL", confidenceScore: 91 }),
    ]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });

    renderRadarPage();

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText("Long Call")).toBeInTheDocument();
  });

  it("filters out opportunities below the user's minimum confidence setting", () => {
    const summary = makeSummary([
      makeOpportunity({ underlyingSymbol: "NIFTY", confidenceScore: 90 }),
      makeOpportunity({ underlyingSymbol: "RELIANCE", confidenceScore: 40 }),
    ]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });

    renderRadarPage({ minConfidence: 70 });

    const rows = screen.getAllByRole("row").slice(1);
    // NIFTY is offered; RELIANCE stays in the same table as "No suitable strategy", saying why.
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("NIFTY")).toBeInTheDocument();
    expect(within(rows[1]).getByText("RELIANCE")).toBeInTheDocument();
    expect(within(rows[1]).getByText("No suitable strategy")).toBeInTheDocument();
    expect(within(rows[1]).getByText(/model fit 40\) is below your minimum model fit of 70/)).toBeInTheDocument();
  });

  it("explains that settings are hiding otherwise-found opportunities, distinct from a genuinely empty scan", () => {
    const summary = makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY", confidenceScore: 40 })]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });

    renderRadarPage({ minConfidence: 70 });

    // The sentence splits across a <Link> element ("your <Link>Settings</Link>
    // are hiding..."), so match on the containing <p>'s full text content
    // rather than a regex that can't span the element boundary.
    expect(
      screen.getByText((_, element) => element?.tagName === "P" && /are hiding all of them/i.test(element.textContent ?? ""))
    ).toBeInTheDocument();
  });

  const decision = (underlyingSymbol: string, noTradeCodes: string[]) => ({
    underlyingSymbol, decision: "NO_TRADE" as const, reason: "x", evaluatedAt: "2026-09-16T05:00:00.000Z", noTradeCodes,
  });

  it("an empty scan with no decisions yet says the radar hasn't completed a scan", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([]), isLoading: false, isFetching: false });

    renderRadarPage();

    expect(screen.getByText(/hasn't completed a scan yet/i)).toBeInTheDocument();
  });

  it("an empty scan caused by missing daily history says so instead of blaming a transient hiccup", () => {
    const data = { ...makeSummary([]), symbolDecisions: [decision("ADANIENT", ["INSUFFICIENT_HISTORY"]), decision("AXISBANK", ["INSUFFICIENT_HISTORY"])] };
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data, isLoading: false, isFetching: false });

    renderRadarPage();

    expect(screen.getByText(/No daily price history on the server for 2 of 2 symbols/i)).toBeInTheDocument();
    expect(screen.queryByText(/found nothing this scan/i)).not.toBeInTheDocument();
  });

  it("an empty scan where every symbol was evaluated and passed on calls no-trade a valid answer", () => {
    const data = { ...makeSummary([]), symbolDecisions: [decision("NIFTY", ["NO_DIRECTIONAL_EDGE"]), decision("TCS", ["EVENT_RISK"])] };
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data, isLoading: false, isFetching: false });

    renderRadarPage();

    expect(screen.getByText(/All 2 symbols were evaluated and none passed every check/i)).toBeInTheDocument();
  });

  it("paginates 25 rows at a time, and the page size can be 10, 25, 50 or 100 (remembered)", async () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      makeOpportunity({ underlyingSymbol: `SYM${i}`, confidenceScore: 90 - i })
    );
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary(many), isLoading: false, isFetching: false });

    renderRadarPage();

    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(26); // header + 25 rows
    expect(screen.getByText("Showing 1–25 of 30")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /next/i }));

    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(6); // header + remaining 5 rows

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "10");
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(localStorage.getItem("radar.pageSize")).toBe("10");
  });

  describe("live socket summary", () => {
    it("renders the socket-pushed summary instead of the one-time REST snapshot, once one has arrived", () => {
      const staleRest = makeSummary([makeOpportunity({ underlyingSymbol: "STALE_REST_ONLY", confidenceScore: 99 })]);
      useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: staleRest, isLoading: false, isFetching: false });

      const liveSummary = makeSummary([makeOpportunity({ underlyingSymbol: "LIVE_VIA_SOCKET", confidenceScore: 95 })]);
      renderRadarPage(undefined, liveSummary);

      expect(screen.queryByText("STALE_REST_ONLY")).not.toBeInTheDocument();
      const rows = screen.getAllByRole("row").slice(1);
      expect(within(rows[0]).getByText("LIVE_VIA_SOCKET")).toBeInTheDocument();
    });

    it("drops the Loading indicator once a socket frame has arrived (the feed pill shows the live state)", () => {
      useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: undefined, isLoading: false, isFetching: false });
      renderRadarPage(undefined, makeSummary([]));

      expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
      expect(screen.queryByText(/updated every/i)).not.toBeInTheDocument();
    });

    it("still shows the REST snapshot while no socket frame has arrived yet", () => {
      const summary = makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY", confidenceScore: 84 })]);
      useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });

      renderRadarPage(); // no liveSummary -> radar.summary stays null

      expect(screen.getByRole("heading", { name: "NIFTY" })).toBeInTheDocument();
    });
  });
});

describe("RadarPage - rulebook view", () => {
  beforeEach(() => {
    useGetRadarTopOpportunitiesQuery.mockReset();
  });

  it("shows the rulebook state, qualitative confidence, expiry and exit plan per row", () => {
    const summary = makeSummary([
      makeOpportunity({
        recommendationState: "QUALIFIED",
        confidenceLevels: { direction: "HIGH", volatility: "MEDIUM", execution: "HIGH", overall: "HIGH" },
        expiry: "2026-09-29",
        exitPlan: { kind: "DEBIT", entryPerUnit: 65, targetPnl: 2400, targetValuePerUnit: 97, targetUnderlying: 24900, stopPnl: -1625, stopValuePerUnit: 32, timeStopAt: "2026-09-26T09:30:00.000Z", timeStopRule: "", profitProtection: [], maxProfit: 6750, maxLoss: 3250, note: "" },
      }),
    ]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });
    renderRadarPage();

    const row = screen.getAllByRole("row")[1];
    expect(within(row).getByText("Ready")).toBeInTheDocument();
    // No five-factor grade on this row: the verdict falls back to the overall model confidence (HIGH -> Best).
    expect(within(row).getByText("Best")).toBeInTheDocument();
    expect(within(row).getByText("+₹2,400")).toBeInTheDocument();
    expect(within(row).getByText("-₹1,625")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Verdict" })).toBeInTheDocument();
    expect(within(row).getByText("Model fit 84 · ranking only")).toBeInTheDocument();
  });

  it("explains every evaluated underlying with no trade, with its codes", () => {
    const summary = {
      ...makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY" })]),
      symbolDecisions: [
        { underlyingSymbol: "NIFTY", decision: "CONFIRMED_SETUP" as const, reason: "READY", evaluatedAt: "2026-09-16T05:00:00.000Z" },
        {
          underlyingSymbol: "TCS",
          decision: "NO_TRADE" as const,
          reason: "No setup passed",
          evaluatedAt: "2026-09-16T05:00:00.000Z",
          marketState: "SIDEWAYS_LOW_VOL",
          finalState: "NO_TRADE" as const,
          noTradeCodes: ["PREMIUM_TOO_LOW", "PROFIT_ZONE_TOO_NARROW"],
          noTradeReason: "TCS is sideways with low volatility but no suitable option structure passes every check.",
        },
      ],
    };
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });
    renderRadarPage();

    // One table: TCS is a row in "Market opportunities", not a separate section.
    expect(screen.queryByText("Why no trade")).not.toBeInTheDocument();
    const tcs = screen.getByText("TCS").closest("tr")!;
    expect(within(tcs).getByText("No suitable strategy")).toBeInTheDocument();
    expect(screen.getByText("TCS")).toBeInTheDocument();
    // Codes read as plain words (the code itself stays on hover), and the reasons are summed up in one line.
    expect(screen.getByText("premium too small after costs")).toHaveAttribute("title", "PREMIUM_TOO_LOW");
    expect(screen.getByLabelText("Why stocks have no setup")).toHaveTextContent("premium too small after costs");
    expect(screen.getByText(/Market Sideways Low Vol/)).toBeInTheDocument();
    // An underlying that IS offered is not listed as a no-trade.
    expect(screen.queryAllByText("NIFTY").every((node) => !node.closest(".no-trade-row"))).toBe(true);
  });
});

describe("RadarPage - §56 ranking", () => {
  beforeEach(() => {
    useGetRadarTopOpportunitiesQuery.mockReset();
  });

  it("orders by expected edge per unit of risk, not by model fit", () => {
    const edge = (edgePerRisk: number) => ({ expectedValue: 0, costs: 0, netEdge: 0, risk: 1, edgePerRisk, forecastVol: 0.15 });
    const summary = makeSummary([
      makeOpportunity({ underlyingSymbol: "NIFTY", confidenceScore: 95, expectedEdge: edge(0.01) }),
      makeOpportunity({ underlyingSymbol: "BANKNIFTY", confidenceScore: 70, expectedEdge: edge(0.06) }),
    ]);
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });
    renderRadarPage();

    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("BANKNIFTY")).toBeInTheDocument();
    expect(within(rows[0]).getByText("6.0% of risk · held to expiry")).toBeInTheDocument();
  });
});

describe("RadarPage - search and the why-no-trade toggle", () => {
  const decision = (underlyingSymbol: string, reason: string) => ({
    underlyingSymbol, decision: "NO_TRADE" as const, reason, evaluatedAt: "2026-09-16T05:00:00.000Z", noTradeCodes: ["NO_STRATEGY_PASSES"], noTradeReason: reason,
  });
  const summaryWith = () => ({
    ...makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY" }), makeOpportunity({ underlyingSymbol: "RELIANCE" })]),
    symbolDecisions: [decision("WIPRO", "WIPRO: support sits before the breakeven"), decision("TCS", "TCS: IV too expensive")],
  });

  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // jsdom always has storage; guard mirrors the page.
    }
  });

  it("the Stock column filter narrows the table to the stocks picked in it", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    renderRadarPage();

    const filter = await openFilter("Stock");
    await userEvent.type(filter.getByRole("textbox", { name: "Search options" }), "relia");
    await userEvent.click(filter.getByRole("checkbox", { name: /RELIANCE/ }));

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText("RELIANCE")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove filter RELIANCE" })).toBeInTheDocument();
    expect(screen.getByText("1 filter")).toBeInTheDocument();
  });

  it("a stock with no setup can be picked too - its reason shows right in the table", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    renderRadarPage();

    await userEvent.click((await openFilter("Stock")).getByRole("checkbox", { name: /WIPRO/ }));

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText("WIPRO")).toBeInTheDocument();
    expect(within(rows[0]).getByText(/WIPRO: support sits before the breakeven/)).toBeInTheDocument();
  });

  it("hides and shows the stocks with no setup, and remembers the choice", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    const { unmount } = renderRadarPage();
    expect(screen.getByText("WIPRO")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /hide stocks with no setup/i }));
    expect(screen.queryByText("WIPRO")).not.toBeInTheDocument();
    expect(screen.getAllByText("RELIANCE").length).toBeGreaterThan(0); // setups stay
    expect(screen.getByRole("button", { name: /show stocks with no setup \(2\)/i })).toBeInTheDocument();

    unmount();
    renderRadarPage();
    expect(screen.queryByText("WIPRO")).not.toBeInTheDocument();
  });

  it("your stock selection scopes the table, the counts and the why-no-setup summary", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    radarSelection.current = { mode: "CUSTOM", instrumentKeys: ["k-rel", "k-wip"], symbols: ["RELIANCE", "WIPRO"], updatedAt: "2026-11-19T10:00:00.000Z" };
    renderRadarPage();

    const symbols = screen.getAllByRole("row").slice(1).map((row) => within(row).queryByText(/^(NIFTY|RELIANCE|WIPRO|TCS)$/)?.textContent);
    expect(symbols).toEqual(["RELIANCE", "WIPRO"]);
    expect(screen.getByText(/Why 1 stock has no setup/)).toBeInTheDocument();
    expect(screen.getByText("2 of 2 shown")).toBeInTheDocument();

    // A one-line scope with a link to Configurations - and no stock-list request.
    const scope = within(screen.getByRole("region", { name: "Stocks on your Radar" }));
    expect(scope.getByText("2 selected stocks")).toBeInTheDocument();
    expect(scope.getByText("RELIANCE, WIPRO")).toBeInTheDocument();
    expect(scope.getByRole("link", { name: /Change in Configurations/ })).toHaveAttribute("href", "/preferences#radar-stocks");
    expect(useGetRadarUniverseQuery).not.toHaveBeenCalled();
  });

  it("an index picked in your Radar selection always shows - even when this browser's preferred markets leave it out", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({
      data: {
        ...makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY" }), makeOpportunity({ underlyingSymbol: "SENSEX" })]),
        symbolDecisions: [decision("BANKNIFTY", "BANKNIFTY: short put not safely below support"), decision("FINNIFTY", "FINNIFTY: expected edge below costs")],
      },
      isLoading: false,
      isFetching: false,
    });
    radarSelection.current = { mode: "CUSTOM", instrumentKeys: ["k1", "k2", "k3", "k4"], symbols: ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"], updatedAt: "2026-11-20T06:00:00.000Z" };
    // The screenshot case: only NIFTY (and stocks) ticked in this browser.
    renderRadarPage({ preferredMarkets: ["NIFTY", "STOCKS"] });

    // SENSEX's setup is listed, and the two indices without one are explained - nothing silently missing.
    const listed = () => screen.getAllByRole("row").slice(1).map((row) => within(row).queryByText(/^(NIFTY|BANKNIFTY|FINNIFTY|SENSEX)$/)?.textContent);
    expect(listed()).toEqual(expect.arrayContaining(["NIFTY", "SENSEX"]));
    expect(screen.getByText(/Why 2 stocks have no setup/)).toBeInTheDocument();
    if (!listed().includes("BANKNIFTY")) await userEvent.click(screen.getByRole("button", { name: /Show stocks with no setup/ }));
    expect(listed()).toEqual(expect.arrayContaining(["BANKNIFTY", "FINNIFTY"]));
  });

  it("an empty custom selection shows nothing - never all stocks - and offers to show all", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    radarSelection.current = { mode: "CUSTOM", instrumentKeys: [], symbols: [], updatedAt: "2026-11-19T10:00:00.000Z" };
    renderRadarPage();

    expect(screen.getAllByRole("row")).toHaveLength(1); // header only
    expect(within(screen.getByRole("region", { name: "Stocks on your Radar" })).getByText("No stocks selected")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pick stocks in Configurations" })).toHaveAttribute("href", "/preferences#radar-stocks");
    await userEvent.click(screen.getByRole("button", { name: "show all stocks" }));
    expect(saveRadarSelection).toHaveBeenCalledWith({ mode: "ALL", instrumentKeys: [] });
  });

  it("the overview card counts past opportunities for your stocks, and opens them - sharing the Past tab's request", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    radarSelection.current = { mode: "CUSTOM", instrumentKeys: ["k-rel", "k-wip"], symbols: ["RELIANCE", "WIPRO"], updatedAt: "2026-11-19T10:00:00.000Z" };
    useGetPastOpportunitiesQuery.mockClear().mockImplementation(() => ({
      data: { signals: [], total: 9, categoryCounts: { COMPLETED: 1, EXPIRED: 0, INVALIDATED: 3, REPLACED: 5, NO_LONGER_SUITABLE: 0 } } as unknown,
      isFetching: false, isError: false, refetch: vi.fn(),
    }));
    renderRadarPage();

    const card = screen.getByText("Past opportunities · Today").closest("article")!;
    expect(within(card).getByText("9")).toBeInTheDocument();
    expect(within(card).getByText("5 replaced · 3 invalidated · 1 completed")).toBeInTheDocument();
    expect(screen.queryByText(/Track record/)).not.toBeInTheDocument();

    const cardArgs = useGetPastOpportunitiesQuery.mock.calls[0][0];
    await userEvent.click(within(card).getByRole("button", { name: /See them/ }));
    expect(screen.getByRole("tab", { name: /Past/ })).toHaveAttribute("aria-selected", "true");
    // The tab opens with exactly the card's request - one cached call, not two.
    expect(useGetPastOpportunitiesQuery.mock.calls.at(-1)![0]).toEqual(cardArgs);
    expect(cardArgs).toMatchObject({ symbols: ["RELIANCE", "WIPRO"], page: 1, pageSize: 25, sort: "NEWEST" });
    useGetPastOpportunitiesQuery.mockReset().mockImplementation(() => ({ data: undefined, isFetching: false, isError: false, refetch: vi.fn() }));
  });

  it("Columns: hides a column in the header and every row, remembers it, and Show all columns brings it back", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summaryWith(), isLoading: false, isFetching: false });
    const { unmount } = renderRadarPage();
    const headers = () => screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    // Every row's cells (counting the "no setup" reason's span) line up with the header.
    const rowWidths = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").reduce((sum, cell) => sum + ((cell as HTMLTableCellElement).colSpan || 1), 0));
    expect(headers()).toContain("Chance");
    expect(rowWidths().every((width) => width === headers().length)).toBe(true);

    await userEvent.click(screen.getByText("Columns"));
    const menu = within(screen.getByRole("group", { name: "Columns to show" }));
    // Stock and Actions are always shown - not offered.
    expect(menu.queryByRole("checkbox", { name: "Stock" })).not.toBeInTheDocument();
    await userEvent.click(menu.getByRole("checkbox", { name: "Chance" }));
    expect(headers()).not.toContain("Chance");
    expect(rowWidths().every((width) => width === headers().length)).toBe(true);
    expect(JSON.parse(localStorage.getItem("tradebuddy.radar.current.hiddenColumns")!)).toEqual(["chance"]);

    unmount();
    renderRadarPage();
    expect(headers()).not.toContain("Chance");
    await userEvent.click(screen.getByText("Columns"));
    await userEvent.click(screen.getByRole("button", { name: "Show all columns" }));
    expect(headers()).toContain("Chance");
  });
});

describe("RadarPage - setups ruled out for this user appear in the same table", () => {
  const blocked = [{ underlyingSymbol: "BAJAJFINSV", strategy: "BEAR_CALL_SPREAD" as const, strategyLabel: "Bear Call Spread", reason: "Risk limits: Needs ~₹13224 margin but only ₹0 is available" }];

  // An earlier test hides "Why no trade", and that choice is remembered per browser.
  beforeEach(() => localStorage.clear());

  it("shows the stock as \"No suitable strategy\" with the reason", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: { ...makeSummary([makeOpportunity({ underlyingSymbol: "TCS" })]), blockedForYou: blocked }, isLoading: false, isFetching: false });
    renderRadarPage();

    const row = screen.getByText("BAJAJFINSV").closest("tr")!;
    expect(within(row).getByText("No suitable strategy")).toBeInTheDocument();
    expect(within(row).getByText(/Bear Call Spread: Risk limits: Needs ~₹13224 margin but only ₹0 is available/)).toBeInTheDocument();
  });

  it("the Stock filter finds that row", async () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: { ...makeSummary([makeOpportunity({ underlyingSymbol: "TCS" })]), blockedForYou: blocked }, isLoading: false, isFetching: false });
    renderRadarPage();

    await userEvent.click((await openFilter("Stock")).getByRole("checkbox", { name: /BAJAJFINSV/ }));

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText(/Risk limits: Needs ~₹13224 margin/)).toBeInTheDocument();
  });
});

describe("RadarPage - decide from the table, without opening the detail page", () => {
  const weakGrade = {
    level: "LOW" as const, points: 3, cap: "risk / reward and expected profit are weak", summary: "Low: strong liquidity; weak risk / reward, expected profit.",
    factors: [
      { key: "direction" as const, name: "Market direction", level: "MEDIUM" as const, detail: "" },
      { key: "riskReward" as const, name: "Risk / reward", level: "LOW" as const, detail: "" },
      { key: "confidence" as const, name: "Model confidence", level: "MEDIUM" as const, detail: "" },
      { key: "liquidity" as const, name: "Liquidity", level: "HIGH" as const, detail: "" },
      { key: "expectedProfit" as const, name: "Expected profit", level: "LOW" as const, detail: "" },
    ],
  };
  const bestGrade = { ...weakGrade, level: "HIGH" as const, cap: null, summary: "High", factors: weakGrade.factors.map((f) => ({ ...f, level: "HIGH" as const })) };
  const sbin = () => makeOpportunity({
    underlyingSymbol: "SBIN", strategy: "BEAR_CALL_SPREAD", strategyLabel: "Bear Call Spread", confidenceScore: 93.47, grade: weakGrade, netPremium: 3218, maxLoss: 11783, maxProfit: 3218, probabilityOfProfit: 72, breakevens: [831.5],
    legs: [{ action: "SELL", optionType: "CE", strike: 820 }, { action: "BUY", optionType: "CE", strike: 840 }] as never, marginRequired: 11783, expiry: "2027-10-27",
    expectedEdge: { expectedValue: 650, costs: 84, netEdge: 566, risk: 11783, edgePerRisk: 0.048, forecastVol: 0.2 },
    signalSince: new Date(Date.now() - 42 * 60_000).toISOString(),
  });
  const infy = () => makeOpportunity({ underlyingSymbol: "INFY", strategy: "BULL_CALL_SPREAD", confidenceScore: 71, grade: bestGrade, maxLoss: 4000, maxProfit: 6000, probabilityOfProfit: 52, expectedEdge: { expectedValue: 0, costs: 0, netEdge: 900, risk: 4000, edgePerRisk: 0.22, forecastVol: 0.2 } });

  beforeEach(() => {
    useGetRadarTopOpportunitiesQuery.mockReset();
    useGetRadarHistoryQuery.mockReset().mockReturnValue({ data: undefined, isLoading: false, isError: false });
    try {
      localStorage.clear();
    } catch {
      // jsdom always has storage.
    }
  });

  it("D-01 the screenshot case reads as one plain verdict (Weak, and why) - not a 93.47 next to two clashing 'Low' chips", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([sbin()]), isLoading: false, isFetching: false });
    renderRadarPage();
    const row = screen.getAllByRole("row")[1];
    expect(within(row).getByText("Weak")).toBeInTheDocument();
    expect(within(row).getByText("Strong: liquidity · Weak: risk / reward, expected profit")).toBeInTheDocument();
    expect(within(row).getByText("Model fit 93.47 · ranking only")).toBeInTheDocument();
    expect(within(row).queryByText("Low")).not.toBeInTheDocument();
    // The trade itself, and the money: risk against reward, chance, breakeven, expected profit after costs.
    expect(within(row).getByText("Sell 820 CE · Buy 840 CE")).toBeInTheDocument();
    expect(within(row).getByText(/You receive ₹3,218 per lot · margin ~₹11,783/)).toBeInTheDocument();
    expect(within(row).getByText("₹11,783")).toBeInTheDocument();
    expect(within(row).getByText("1 : 0.27")).toBeInTheDocument();
    expect(within(row).getByText("72%")).toBeInTheDocument();
    expect(within(row).getByText("to expiry")).toBeInTheDocument();
    expect(within(row).getByText("Breakeven 832")).toBeInTheDocument();
    expect(within(row).getByText("+₹566")).toBeInTheDocument();
    expect(within(row).getByText("Bearish view")).toBeInTheDocument();
    expect(within(row).getByText(/^Live since \d\d:\d\d \(42 min\)$/)).toBeInTheDocument();
  });

  it("D-02 the top card picks by verdict, not model fit - and says so plainly when the best available is weak", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([sbin(), infy()]), isLoading: false, isFetching: false });
    const { unmount } = renderRadarPage();
    expect(screen.getByRole("heading", { name: "INFY" })).toBeInTheDocument();
    expect(screen.getByText("Top signal right now")).toBeInTheDocument();
    expect(within(screen.getAllByRole("row")[1]).getByText("INFY")).toBeInTheDocument();
    unmount();

    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([sbin()]), isLoading: false, isFetching: false });
    renderRadarPage();
    expect(screen.getByText("No strong setup right now")).toBeInTheDocument();
    expect(screen.getByText(/weak - the reward is small for the risk\. Skipping is a valid choice/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Look anyway/ })).toBeInTheDocument();
  });

  it("D-03 column filters combine; chips remove one at a time; an all-hidden table offers to clear them; the choice is remembered", async () => {
    const user = userEvent.setup();
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([sbin(), infy()]), isLoading: false, isFetching: false });
    renderRadarPage();
    const symbols = () => screen.getAllByRole("row").slice(1).map((row) => within(row).queryByText(/^(SBIN|INFY)$/)?.textContent);

    await user.click((await openFilter("Verdict")).getByRole("checkbox", { name: /Best/ }));
    expect(symbols()).toEqual(["INFY"]);
    expect(screen.getByText("1 of 2 shown")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("radar.columnFilters.v1")!).verdicts).toEqual(["BEST"]);
    await user.keyboard("{Escape}");

    // Market view lives in the Strategy column's filter: Best AND Bearish matches nothing.
    await user.selectOptions((await openFilter("Strategy")).getByRole("combobox"), "BEARISH");
    expect(screen.getByText(/Your filters hide all 2 setups/)).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove filter Bearish view" }));
    expect(symbols()).toEqual(["INFY"]);
    await user.click(screen.getAllByRole("button", { name: "Clear all filters" })[0]);
    expect(symbols()).toEqual(["INFY", "SBIN"]);

    // A range: max loss up to 10,000 - SBIN risks 11,783.
    const maxLoss = await openFilter("Max loss / lot");
    await user.type(maxLoss.getByRole("spinbutton", { name: /Max/ }), "10000");
    expect(symbols()).toEqual(["INFY"]);
    expect(screen.getByRole("button", { name: "Remove filter Max loss up to ₹10,000" })).toBeInTheDocument();
    await user.click(maxLoss.getByRole("button", { name: "Reset this column" }));
    expect(symbols()).toEqual(["INFY", "SBIN"]);
  });

  it("D-04 sorting by a column reorders the whole filtered set; missing values go last", async () => {
    const user = userEvent.setup();
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: makeSummary([sbin(), infy()]), isLoading: false, isFetching: false });
    renderRadarPage();
    const symbols = () => screen.getAllByRole("row").slice(1).map((row) => within(row).queryByText(/^(SBIN|INFY)$/)?.textContent);

    await user.click(screen.getByRole("button", { name: "Chance" }));
    expect(symbols()).toEqual(["SBIN", "INFY"]); // 72% before 52%
    await user.click(screen.getByRole("button", { name: "Chance" }));
    expect(symbols()).toEqual(["INFY", "SBIN"]);
    await user.click(screen.getByRole("button", { name: "Back to Best first" }));
    expect(symbols()).toEqual(["INFY", "SBIN"]);
  });

  it("D-05 Buy, Watchlist and Details are always there; Buy is off with the reason when the market is closed", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: { ...makeSummary([infy()]), isMarketOpen: false }, isLoading: false, isFetching: false });
    renderRadarPage();
    const row = screen.getAllByRole("row")[1];
    expect(within(row).getByRole("button", { name: /^Buy INFY BULL_CALL_SPREAD - unavailable: Market closed/ })).toBeDisabled();
    expect(within(row).getByText("Market closed - last evaluation, not executable")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "View INFY details" })).toHaveAttribute("href", "/opportunity/INFY/BULL_CALL_SPREAD");
    expect(screen.getByText(/Market closed - showing the last evaluation/)).toHaveAttribute("role", "status");
  });
});

describe("RadarPage - safe mode", () => {
  it("shows no caution / safe-mode banner - the Guide explains why a Best setup can sit at Watch", () => {
    const summary = { ...makeSummary([]), isMarketOpen: true, safeMode: { level: "CAUTION", source: "AUTO", readyScoreBoost: 10, allowUnlimitedRisk: false, allowReady: true, reasons: ["India VIX spike"], since: "2026-10-19T03:45:05.000Z" } } as RadarSummaryDto;
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: summary, isLoading: false, isFetching: false });
    renderRadarPage();
    expect(screen.queryByRole("status", { name: "Safe mode" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Caution mode/)).not.toBeInTheDocument();
  });
});
