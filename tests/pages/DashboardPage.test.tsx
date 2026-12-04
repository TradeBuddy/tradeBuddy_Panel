import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import localSettingsReducer from "../../src/features/settings/localSettingsSlice";
import authReducer from "../../src/features/auth/authSlice";
import { MemoryRouter } from "react-router-dom";
import { baseApi } from "../../src/api/baseApi";
import marketReducer from "../../src/features/market/marketSlice";
import radarReducer from "../../src/features/radar/radarSlice";
import type { RankedOpportunityDto, RadarSummaryDto } from "../../src/api/types";

const useGetRadarTopOpportunitiesQuery = vi.fn();
vi.mock("../../src/api/radarApi", () => ({
  // Auto-trade signals panel (Radar page): not under test here - render nothing.
  useGetAutoSignalsQuery: () => ({ data: undefined, isLoading: false, isError: true }),
  useGetRadarTopOpportunitiesQuery: (...args: unknown[]) => useGetRadarTopOpportunitiesQuery(...args),
}));

const useGetDashboardMarketDataQuery = vi.fn();
vi.mock("../../src/api/marketApi", () => ({
  useGetDashboardMarketDataQuery: (...args: unknown[]) => useGetDashboardMarketDataQuery(...args),
}));

import { DashboardPage } from "../../src/pages/DashboardPage";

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
    legs: [{ action: "BUY", optionType: "CE", strike: 24800, expiry: "2026-09-25", instrumentKey: "a", symbol: "a", ltp: 1, bid: null, ask: null, volume: null, oi: null, lotSize: 50 }],
    netGreeks: { delta: 0.4, gamma: 0.002, theta: -5, vega: 8 },
    probabilityOfProfit: 55,
    reason: "NIFTY is trending and bullish - a Bull Call Spread fits this setup.",
    marketEvidence: { regimeCondition: "TRENDING", regimeSentiment: "BULLISH", indiaVix: 13.8, putCallRatio: 1.05, averageIv: 0.14, eventRisk: null },
    scoreBreakdown: { regimeClarity: 20, liquidity: 18, ivPositioning: 10, vixAdjustment: 8, expirySweetSpot: 10, riskRewardScore: 10, eventRiskPenalty: 0, riskLevelAdjustment: 10 },
    lastRecalculated: "2026-09-16T05:00:00.000Z",
    ...overrides,
  };
}

function makeSummary(topOpportunities: RankedOpportunityDto[]): RadarSummaryDto {
  return {
    isMarketOpen: true,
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

function renderDashboard(liveSummary?: RadarSummaryDto) {
  const store = configureStore({
    // auth: the app-wide setup checklist reads the session (signed out here, so it stays hidden).
    reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, market: marketReducer, radar: radarReducer, localSettings: localSettingsReducer },
    preloadedState: liveSummary ? { radar: { connected: true, alerts: [], summary: liveSummary } } : {},
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </Provider>
  );
}

beforeEach(() => {
  useGetRadarTopOpportunitiesQuery.mockReset();
  useGetDashboardMarketDataQuery.mockReset();
  useGetDashboardMarketDataQuery.mockReturnValue({ data: [], isLoading: false });
});

describe("DashboardPage - live radar summary", () => {
  it("renders the REST snapshot's top opportunity before any socket frame has arrived", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({
      data: makeSummary([makeOpportunity({ underlyingSymbol: "NIFTY", strategyLabel: "Bull Call Spread", maxLoss: 3250, maxProfit: 6750 })]),
      isFetching: false,
    });

    renderDashboard();

    // The pick also appears in "Top three opportunities"; "Today's Best Setup" is the card under test.
    const best = within(screen.getByRole("region", { name: "Today's Best Setup" }));
    expect(best.getByText("Bull Call Spread")).toBeInTheDocument();
    expect(best.getByText("₹3,250")).toBeInTheDocument();
  });

  it("renders the socket-pushed summary instead, once one has arrived - not the stale REST snapshot", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({
      data: makeSummary([makeOpportunity({ underlyingSymbol: "STALE", strategyLabel: "Stale REST Strategy" })]),
      isFetching: false,
    });
    const liveSummary = makeSummary([makeOpportunity({ underlyingSymbol: "LIVE", strategyLabel: "Live Socket Strategy", maxLoss: 1111, maxProfit: 2222 })]);

    renderDashboard(liveSummary);

    expect(screen.queryByText("Stale REST Strategy")).not.toBeInTheDocument();
    const best = within(screen.getByRole("region", { name: "Today's Best Setup" }));
    expect(best.getByText("Live Socket Strategy")).toBeInTheDocument();
    expect(best.getByText("₹1,111")).toBeInTheDocument();
    expect(best.getByText("₹2,222")).toBeInTheDocument();
  });

  it("shows the no-opportunity message when the live summary has nothing, without waiting on REST", () => {
    useGetRadarTopOpportunitiesQuery.mockReturnValue({
      data: makeSummary([makeOpportunity({ underlyingSymbol: "STALE_STILL_HAS_ONE" })]),
      isFetching: false,
    });

    renderDashboard(makeSummary([]));

    expect(screen.getByText(/no qualifying opportunity/i)).toBeInTheDocument();
  });
});

describe("DashboardPage - same answer as the radar", () => {
  it("shows the radar's top signal, not a different 'best advice' pick, with the radar's own labels", () => {
    const grade = (level: "HIGH" | "LOW") => ({ level, points: level === "HIGH" ? 9 : 3, factors: [], cap: null, summary: level });
    const weak = makeOpportunity({ underlyingSymbol: "ADANIENT", strategy: "BEAR_PUT_SPREAD", strategyLabel: "Weak Pick", status: "READY", grade: grade("LOW"), recommendationState: "QUALIFIED" });
    const best = makeOpportunity({ underlyingSymbol: "HINDUNILVR", strategy: "BEAR_PUT_SPREAD", strategyLabel: "Radar Top", status: "WATCH", grade: grade("HIGH"), recommendationState: "WAIT_CONFIRMATION", confidenceScore: 100 });
    useGetRadarTopOpportunitiesQuery.mockReturnValue({ data: { ...makeSummary([weak, best]), bestAdvice: [weak] }, isFetching: false });
    renderDashboard();
    // The best-setup card names the radar's own top signal; the weaker one may still be listed under "Top three".
    const card = within(screen.getByRole("region", { name: "Today's Best Setup" }));
    expect(card.getByText("Radar Top")).toBeInTheDocument();
    expect(card.queryByText("Weak Pick")).not.toBeInTheDocument();
    expect(card.getByText("Wait Confirmation")).toBeInTheDocument();
    expect(card.getByText("Best · 100")).toBeInTheDocument();
    expect(card.queryByText("Confidence")).not.toBeInTheDocument();
  });
});
