import { describe, expect, it } from "vitest";
import reducer, {
  radarAlertReceived,
  radarAlertsHydrated,
  radarSocketConnected,
  radarSocketDisconnected,
  radarSummaryReceived,
  radarSymbolWatched,
  radarOpportunityDetailReceived,
} from "../../../src/features/radar/radarSlice";
import type { OpportunityResponseDto, RadarAlertDto, RadarSummaryDto } from "../../../src/api/types";

function makeOpportunityResponse(overrides: Partial<OpportunityResponseDto> = {}): OpportunityResponseDto {
  return {
    underlyingSymbol: "INFY",
    regime: {
      sentiment: "BULLISH",
      condition: "TRENDING",
      computedAt: "2026-09-22T05:00:00.000Z",
      indicators: {
        ltp: 1800, dayOpen: 1790, dayHigh: 1810, dayLow: 1785, priceChangePercent: 0.5, dayRangePercent: 1.2,
        putCallRatio: 1.1, averageIv: 0.2, indiaVix: 13, totalOptionVolume: 1000, totalOptionOi: 2000, nearestExpiry: "2026-09-25T00:00:00.000Z",
      },
    },
    opportunities: [],
    noOpportunityReason: null,
    ...overrides,
  };
}

function makeSummary(overrides: Partial<RadarSummaryDto> = {}): RadarSummaryDto {
  return {
    isMarketOpen: true,
    marketMode: { sentiment: "BULLISH", condition: "TRENDING", description: "Market is trending with bullish sentiment" },
    indiaVix: null,
    majorEventRisk: { active: false, name: null, riskLevel: null, warning: null },
    optionsEnvironment: "MODERATE_VOLATILITY",
    trackedUnderlyingsCount: 8,
    totalOpportunitiesFound: 0,
    topOpportunities: [],
    lastRecalculated: "2026-09-16T05:00:00.000Z",
    ...overrides,
  };
}

function makeAlert(overrides: Partial<RadarAlertDto> = {}): RadarAlertDto {
  return {
    id: "alert-1",
    type: "STATE_CHANGE",
    underlyingSymbol: "NIFTY",
    strategy: "BULL_CALL_SPREAD",
    previousState: "WATCH",
    newState: "READY",
    confidenceScore: 84,
    scoreShift: 12,
    message: "NIFTY Bull Call Spread moved from WATCH to READY",
    timestamp: "2026-09-16T05:00:00.000Z",
    ...overrides,
  };
}

describe("radarSlice", () => {
  it("starts disconnected with no alerts and no live summary yet", () => {
    const state = reducer(undefined, { type: "@@INIT" });
    expect(state).toEqual({ connected: false, alerts: [], summary: null, watchedSymbol: null, opportunityDetail: null });
  });

  it("tracks socket connect/disconnect", () => {
    let state = reducer(undefined, radarSocketConnected());
    expect(state.connected).toBe(true);

    state = reducer(state, radarSocketDisconnected());
    expect(state.connected).toBe(false);
  });

  describe("radarAlertReceived", () => {
    it("prepends a new alert (newest first)", () => {
      const first = makeAlert({ id: "a1", timestamp: "2026-09-16T05:00:00.000Z" });
      const second = makeAlert({ id: "a2", timestamp: "2026-09-16T05:01:00.000Z" });

      let state = reducer(undefined, radarAlertReceived(first));
      state = reducer(state, radarAlertReceived(second));

      expect(state.alerts.map((a) => a.id)).toEqual(["a2", "a1"]);
    });

    it("ignores a redelivered alert with the same id instead of duplicating it", () => {
      const alert = makeAlert({ id: "dup-1" });
      let state = reducer(undefined, radarAlertReceived(alert));
      state = reducer(state, radarAlertReceived(alert));

      expect(state.alerts).toHaveLength(1);
    });

    it("caps the list at 50 alerts, dropping the oldest", () => {
      let state = reducer(undefined, { type: "@@INIT" });
      for (let i = 0; i < 55; i++) {
        state = reducer(state, radarAlertReceived(makeAlert({ id: `a${i}`, timestamp: `2026-09-16T05:${String(i).padStart(2, "0")}:00.000Z` })));
      }

      expect(state.alerts).toHaveLength(50);
      // Newest (a54) survives, oldest (a0..a4) are dropped.
      expect(state.alerts[0].id).toBe("a54");
      expect(state.alerts.some((a) => a.id === "a0")).toBe(false);
    });
  });

  describe("radarAlertsHydrated", () => {
    it("merges persisted history with existing live alerts without duplicating shared ids", () => {
      const live = makeAlert({ id: "shared", timestamp: "2026-09-16T05:05:00.000Z", message: "live version" });
      const older = makeAlert({ id: "older", timestamp: "2026-09-16T05:00:00.000Z" });

      let state = reducer(undefined, radarAlertReceived(live));
      state = reducer(state, radarAlertsHydrated([makeAlert({ id: "shared", message: "persisted version" }), older]));

      const shared = state.alerts.find((a) => a.id === "shared");
      expect(state.alerts).toHaveLength(2);
      // The live copy already in the store wins over the hydrated duplicate.
      expect(shared?.message).toBe("live version");
    });

    it("sorts the merged list newest-first by timestamp", () => {
      const history = [
        makeAlert({ id: "old", timestamp: "2026-09-16T04:00:00.000Z" }),
        makeAlert({ id: "newest", timestamp: "2026-09-16T06:00:00.000Z" }),
        makeAlert({ id: "middle", timestamp: "2026-09-16T05:00:00.000Z" }),
      ];

      const state = reducer(undefined, radarAlertsHydrated(history));

      expect(state.alerts.map((a) => a.id)).toEqual(["newest", "middle", "old"]);
    });

    it("caps the merged result at 50 alerts", () => {
      const history = Array.from({ length: 60 }, (_, i) =>
        makeAlert({ id: `h${i}`, timestamp: `2026-09-16T${String(i % 24).padStart(2, "0")}:00:00.000Z` })
      );

      const state = reducer(undefined, radarAlertsHydrated(history));

      expect(state.alerts).toHaveLength(50);
    });
  });

  describe("radarSummaryReceived", () => {
    it("is null until the first summary arrives", () => {
      const state = reducer(undefined, { type: "@@INIT" });
      expect(state.summary).toBeNull();
    });

    it("stores the summary once received", () => {
      const summary = makeSummary({ totalOpportunitiesFound: 3 });
      const state = reducer(undefined, radarSummaryReceived(summary));
      expect(state.summary).toEqual(summary);
    });

    it("replaces the previous summary wholesale on the next frame, not a merge", () => {
      let state = reducer(undefined, radarSummaryReceived(makeSummary({ trackedUnderlyingsCount: 8 })));
      state = reducer(state, radarSummaryReceived(makeSummary({ trackedUnderlyingsCount: 12 })));

      expect(state.summary?.trackedUnderlyingsCount).toBe(12);
    });

    it("doesn't touch alerts or connection state", () => {
      let state = reducer(undefined, radarSocketConnected());
      state = reducer(state, radarAlertReceived(makeAlert()));
      state = reducer(state, radarSummaryReceived(makeSummary()));

      expect(state.connected).toBe(true);
      expect(state.alerts).toHaveLength(1);
    });
  });

  describe("radarSymbolWatched / radarOpportunityDetailReceived", () => {
    it("records the watched symbol", () => {
      const state = reducer(undefined, radarSymbolWatched("INFY"));
      expect(state.watchedSymbol).toBe("INFY");
    });

    it("clears any live detail already held when the watched symbol changes", () => {
      let state = reducer(undefined, radarSymbolWatched("INFY"));
      state = reducer(state, radarOpportunityDetailReceived(makeOpportunityResponse({ underlyingSymbol: "INFY" })));
      expect(state.opportunityDetail?.underlyingSymbol).toBe("INFY");

      state = reducer(state, radarSymbolWatched("TCS"));

      expect(state.watchedSymbol).toBe("TCS");
      expect(state.opportunityDetail).toBeNull(); // INFY's data must not show under TCS
    });

    it("is a no-op when re-set to the symbol already being watched - doesn't clear an already-live detail", () => {
      let state = reducer(undefined, radarSymbolWatched("INFY"));
      state = reducer(state, radarOpportunityDetailReceived(makeOpportunityResponse({ underlyingSymbol: "INFY" })));

      state = reducer(state, radarSymbolWatched("INFY"));

      expect(state.opportunityDetail).not.toBeNull();
    });

    it("accepts a detail frame that matches the watched symbol", () => {
      let state = reducer(undefined, radarSymbolWatched("INFY"));
      const detail = makeOpportunityResponse({ underlyingSymbol: "INFY" });
      state = reducer(state, radarOpportunityDetailReceived(detail));

      expect(state.opportunityDetail).toEqual(detail);
    });

    it("discards a stale detail frame for a symbol that isn't (or is no longer) being watched", () => {
      let state = reducer(undefined, radarSymbolWatched("TCS"));
      state = reducer(state, radarOpportunityDetailReceived(makeOpportunityResponse({ underlyingSymbol: "INFY" })));

      expect(state.opportunityDetail).toBeNull();
    });

    it("clears the watched symbol and its detail when told nothing is being watched", () => {
      let state = reducer(undefined, radarSymbolWatched("INFY"));
      state = reducer(state, radarOpportunityDetailReceived(makeOpportunityResponse({ underlyingSymbol: "INFY" })));

      state = reducer(state, radarSymbolWatched(null));

      expect(state.watchedSymbol).toBeNull();
      expect(state.opportunityDetail).toBeNull();
    });
  });
});
