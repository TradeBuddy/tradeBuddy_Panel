import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import { baseApi } from "../../../src/api/baseApi";
import authReducer from "../../../src/features/auth/authSlice";
import localSettingsReducer from "../../../src/features/settings/localSettingsSlice";
import radarReducer, { radarSummaryReceived } from "../../../src/features/radar/radarSlice";
import timelineReducer, { ENDED_AFTER_MS, matchesSettings, trackSignals, type SignalTimelineState } from "../../../src/features/radar/signalTimelineSlice";
import { SignalTimeline } from "../../../src/features/radar/SignalTimeline";
import { InfoTip } from "../../../src/components/InfoTip";
import { GuidePage } from "../../../src/pages/GuidePage";
import { guide } from "../../../src/features/guide/glossary";
import type { RadarSummaryDto, RankedOpportunityDto } from "../../../src/api/types";

const T0 = Date.parse("2026-10-26T05:00:00.000Z"); // 10:30 IST
const LEGS = [
  { action: "BUY", optionType: "CE", strike: 25000, expiry: "2026-10-27", instrumentKey: "a", symbol: "a", ltp: 140, bid: 139, ask: 141, volume: 1, oi: 1, lotSize: 75, entryPrice: 141 },
  { action: "SELL", optionType: "CE", strike: 25200, expiry: "2026-10-27", instrumentKey: "b", symbol: "b", ltp: 75, bid: 74, ask: 76, volume: 1, oi: 1, lotSize: 75, entryPrice: 74 },
] as RankedOpportunityDto["legs"];

function opp(symbol: string, overrides: Partial<RankedOpportunityDto> = {}): RankedOpportunityDto {
  return {
    rank: 1, underlyingSymbol: symbol, strategy: "BULL_CALL_SPREAD", strategyLabel: "Bull Call Spread", status: "READY", recommendationState: "QUALIFIED", confidenceScore: 84, riskClass: "MODERATE", spotPrice: 24950,
    netPremium: -65, maxLoss: 3250, maxProfit: 6750, riskRewardRatio: 2.08, breakevens: [], legs: LEGS, netGreeks: { delta: 0.4, gamma: 0, theta: -5, vega: 8 }, probabilityOfProfit: 55,
    reason: "", marketEvidence: { regimeCondition: "TRENDING", regimeSentiment: "BULLISH", indiaVix: 13, putCallRatio: 1, averageIv: 0.14, eventRisk: null },
    scoreBreakdown: { regimeClarity: 0, liquidity: 0, ivPositioning: 0, vixAdjustment: 0, expirySweetSpot: 0, riskRewardScore: 0, eventRiskPenalty: 0, riskLevelAdjustment: 0 }, lastRecalculated: new Date(T0).toISOString(),
    ...overrides,
  } as RankedOpportunityDto;
}

const summary = (opps: RankedOpportunityDto[], at: number, extra: Partial<RadarSummaryDto> = {}): RadarSummaryDto =>
  ({ isMarketOpen: true, dataStatus: "LIVE", marketMode: { sentiment: "BULLISH", condition: "TRENDING", description: "" }, indiaVix: null, majorEventRisk: { active: false, name: null, riskLevel: null, warning: null }, optionsEnvironment: "MODERATE_VOLATILITY", trackedUnderlyingsCount: 1, totalOpportunitiesFound: opps.length, topOpportunities: opps, lastRecalculated: new Date(at).toISOString(), ...extra }) as RadarSummaryDto;

const MEDIUM = { level: "MEDIUM", points: 6, factors: [], cap: null, summary: "Medium" } as never;
const fresh = (): SignalTimelineState => ({ day: "2026-10-26", entries: [] });

describe("trackSignals", () => {
  it("logs a Ready setup once, keeps it through a short blip, and records when and why it went", () => {
    const state = fresh();
    trackSignals(state, summary([opp("TCS")], T0), T0);
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]).toMatchObject({ symbol: "TCS", live: true, seen: false, readyAt: new Date(T0).toISOString() });

    // Missing for one scan - still live.
    trackSignals(state, summary([], T0 + 3_000), T0 + 3_000);
    expect(state.entries[0].live).toBe(true);
    // Back on the next scan: the blip leaves no trace.
    trackSignals(state, summary([opp("TCS")], T0 + 6_000), T0 + 6_000);
    expect(state.entries[0]).toMatchObject({ live: true, missingSince: null, returns: 0 });

    // Really gone: dropped to Watch for longer than the grace window.
    const watch = opp("TCS", { status: "WATCH", recommendationState: "WATCH", grade: MEDIUM });
    trackSignals(state, summary([watch], T0 + 9_000), T0 + 9_000);
    trackSignals(state, summary([watch], T0 + 9_000 + ENDED_AFTER_MS), T0 + 9_000 + ENDED_AFTER_MS);
    expect(state.entries[0]).toMatchObject({ live: false, endedAt: new Date(T0 + 9_000).toISOString() });
    expect(state.entries[0].endReason).toMatch(/^Dropped to .* · Watch$/);

    // It comes back: live again, flagged new again.
    state.entries[0].seen = true;
    trackSignals(state, summary([opp("TCS")], T0 + 60_000), T0 + 60_000);
    expect(state.entries[0]).toMatchObject({ live: true, returns: 1, seen: false, endReason: null });
  });

  it("names the radar's own reason when a setup is invalidated", () => {
    const state = fresh();
    trackSignals(state, summary([opp("INFY")], T0), T0);
    const gone = summary([], T0 + ENDED_AFTER_MS, { recentlyInvalidated: [{ underlyingSymbol: "INFY", strategy: "BULL_CALL_SPREAD", previousState: "READY", newState: "INVALIDATED", reason: "Spot broke below 1850", at: "" }] });
    trackSignals(state, summary([], T0 + 1), T0 + 1);
    trackSignals(state, gone, T0 + 1 + ENDED_AFTER_MS);
    expect(state.entries[0].endReason).toBe("Spot broke below 1850");
  });

  it("a stale feed or a closed market never ends anything; a new day starts fresh", () => {
    const state = fresh();
    trackSignals(state, summary([opp("TCS")], T0), T0);
    trackSignals(state, summary([], T0 + 60_000, { dataStatus: "STALE" }), T0 + 60_000);
    trackSignals(state, summary([], T0 + 120_000, { isMarketOpen: false }), T0 + 120_000);
    expect(state.entries[0].live).toBe(true);
    trackSignals(state, summary([], T0 + 24 * 3_600_000), T0 + 24 * 3_600_000);
    expect(state.entries).toHaveLength(0);
  });

  it("only Best or Ready setups are logged", () => {
    const state = fresh();
    trackSignals(state, summary([opp("SBIN", { status: "WATCH", recommendationState: "WATCH", grade: MEDIUM })], T0), T0);
    expect(state.entries).toHaveLength(0);
  });

  it("follows the viewer's radar settings", () => {
    const settings = { minConfidence: 70, maxRisk: "MODERATE", preferredMarkets: ["NIFTY"] };
    expect(matchesSettings({ symbol: "NIFTY", strategy: "BULL_CALL_SPREAD", modelFit: 80 }, settings)).toBe(true);
    expect(matchesSettings({ symbol: "TCS", strategy: "BULL_CALL_SPREAD", modelFit: 80 }, settings)).toBe(false);
    expect(matchesSettings({ symbol: "NIFTY", strategy: "BULL_CALL_SPREAD", modelFit: 60 }, settings)).toBe(false);
  });
});

function renderWithStore(ui: React.ReactNode) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, radar: radarReducer, localSettings: localSettingsReducer, signalTimeline: timelineReducer },
    preloadedState: {
      auth: { isAuthenticated: false, user: null, riskAcknowledged: true },
      localSettings: { preferredMarkets: [], minConfidence: 0, maxRisk: "HIGH", notifications: { readyOpportunity: true, statusChanged: true, confidenceDropped: true, highEventRisk: true } },
      signalTimeline: fresh(),
    } as never,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(<Provider store={store}><MemoryRouter>{ui}</MemoryRouter></Provider>);
  return store;
}

describe("SignalTimeline", () => {
  it("says so when nothing has qualified yet", () => {
    renderWithStore(<SignalTimeline opportunities={[]} />);
    expect(screen.getByText(/Nothing has turned Best or Ready today yet/)).toBeInTheDocument();
  });

  it("shows live entries with Watch and Buy, gone ones with their reason, and marks all seen", async () => {
    const live = opp("TCS");
    const goneOpp = opp("INFY", { strategy: "BEAR_PUT_SPREAD", strategyLabel: "Bear Put Spread" });
    const store = configureStore({
      reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: authReducer, radar: radarReducer, localSettings: localSettingsReducer, signalTimeline: timelineReducer },
      preloadedState: {
        auth: { isAuthenticated: false, user: null, riskAcknowledged: true },
        localSettings: { preferredMarkets: [], minConfidence: 0, maxRisk: "HIGH", notifications: { readyOpportunity: true, statusChanged: true, confidenceDropped: true, highEventRisk: true } },
        signalTimeline: { day: new Date(T0 + 330 * 60_000).toISOString().slice(0, 10), entries: [] },
      } as never,
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
    });
    store.dispatch(radarSummaryReceived(summary([live, goneOpp], T0)));
    store.dispatch(radarSummaryReceived(summary([live], T0 + 1_000)));
    store.dispatch(radarSummaryReceived(summary([live], T0 + 1_000 + ENDED_AFTER_MS)));
    render(<Provider store={store}><MemoryRouter><SignalTimeline opportunities={[live]} /></MemoryRouter></Provider>);

    const panel = screen.getByRole("region", { name: "Signal timeline" });
    expect(within(panel).getByText("2 new")).toBeInTheDocument();
    expect(within(panel).getByText("1 live")).toBeInTheDocument();
    expect(within(panel).getByText("1 gone")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Buy TCS BULL_CALL_SPREAD" })).toBeInTheDocument();
    expect(within(panel).getByText(/No longer offered on the radar/)).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "See INFY now" })).toHaveAttribute("href", "/opportunity/INFY/best");

    await userEvent.click(within(panel).getByRole("button", { name: "Live now" }));
    expect(within(panel).queryByText(/INFY/)).not.toBeInTheDocument();

    await userEvent.click(within(panel).getByRole("button", { name: "Mark all seen" }));
    expect(within(panel).queryByText("2 new")).not.toBeInTheDocument();
    expect(store.getState().signalTimeline.entries.every((entry) => entry.seen)).toBe(true);
  });
});

describe("plain-language guide", () => {
  it("the ? beside a label says what it means and what to do", async () => {
    render(<InfoTip entry={guide("holding", "PROTECT_PROFIT")} />);
    await userEvent.hover(screen.getByRole("button", { name: 'What does "Protect profit" mean?' }));
    const tip = screen.getByRole("tooltip");
    expect(tip).toHaveTextContent(/started to give it back/);
    expect(tip).toHaveTextContent(/What to do: Close it now to keep what is left/);
  });

  it("the guide page lists every label and can be searched", async () => {
    render(<MemoryRouter><GuidePage /></MemoryRouter>);
    expect(screen.getByRole("region", { name: "Advice on a position you bought" })).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search the guide" }), "trailing");
    expect(screen.getByText("Trailing floor")).toBeInTheDocument();
    expect(screen.queryByText("Hold / monitor")).not.toBeInTheDocument();
  });
});
