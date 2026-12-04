import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { OpportunityResponseDto, RadarAlertDto, RadarSummaryDto } from "../../api/types";

const MAX_ALERTS = 50;

interface RadarState {
  connected: boolean;
  alerts: RadarAlertDto[];
  /**
   * The live ranked-opportunity summary (max loss/profit, greeks, everything)
   * pushed over the websocket - the server recomputes and broadcasts this to
   * every entitled client roughly every 3s, so once this is populated it
   * supersedes any one-time REST fetch. `null` until the first frame arrives
   * (e.g. socket still connecting) - callers fall back to a REST snapshot
   * until then.
   */
  summary: RadarSummaryDto | null;
  /**
   * The one symbol OpportunityDetailPage currently wants live updates for -
   * `null` when no detail page is mounted. useRadarSocket watches this and
   * tells the server via a "watch-symbol" message; it's per-user (risk level
   * affects which strikes get picked, not just the score), unlike `summary`
   * above which is the same for everyone.
   */
  watchedSymbol: string | null;
  /** The live detail for `watchedSymbol` - cleared whenever the watched symbol changes, so a stale symbol's data is never shown under a new one. */
  opportunityDetail: OpportunityResponseDto | null;
}

const initialState: RadarState = {
  connected: false,
  alerts: [],
  summary: null,
  watchedSymbol: null,
  opportunityDetail: null,
};

const radarSlice = createSlice({
  name: "radar",
  initialState,
  reducers: {
    radarSocketConnected: (state) => {
      state.connected = true;
    },
    radarSocketDisconnected: (state) => {
      state.connected = false;
      // Without the live push, the last summary is no longer being
      // revalidated - never keep presenting its setups as actionable. Mark
      // them STALE until a fresh frame arrives, and drop the per-symbol
      // detail so the detail page falls back to a fresh server evaluation.
      if (state.summary) {
        state.summary.dataStatus = "STALE";
        for (const opp of state.summary.topOpportunities) opp.status = "STALE";
      }
      state.opportunityDetail = null;
    },
    radarAlertReceived: (state, action: PayloadAction<RadarAlertDto>) => {
      // The websocket can occasionally redeliver the same alert (a
      // reconnect replaying a broadcast this client already saw) - keep the
      // list a proper de-duplicated timeline rather than showing a repeat.
      if (state.alerts.some((alert) => alert.id === action.payload.id)) {
        return;
      }
      state.alerts = [action.payload, ...state.alerts].slice(0, MAX_ALERTS);
    },
    // §30: merges persisted history (fetched once on load) with whatever
    // live alerts already arrived over the websocket before the fetch
    // resolved, so neither source clobbers the other.
    radarAlertsHydrated: (state, action: PayloadAction<RadarAlertDto[]>) => {
      const byId = new Map(state.alerts.map((alert) => [alert.id, alert]));
      for (const alert of action.payload) {
        if (!byId.has(alert.id)) {
          byId.set(alert.id, alert);
        }
      }
      state.alerts = Array.from(byId.values())
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, MAX_ALERTS);
    },
    // A fresh summary always fully replaces the previous one - the server
    // sends a complete snapshot on every broadcast, not a diff.
    radarSummaryReceived: (state, action: PayloadAction<RadarSummaryDto>) => {
      state.summary = action.payload;
    },
    // Called by OpportunityDetailPage on mount/symbol-change/unmount - useRadarSocket
    // reacts to this and sends the actual "watch-symbol" message over the wire.
    radarSymbolWatched: (state, action: PayloadAction<string | null>) => {
      if (state.watchedSymbol === action.payload) {
        return;
      }
      state.watchedSymbol = action.payload;
      // Don't show INFY's numbers while waiting for TCS's first live frame.
      state.opportunityDetail = null;
    },
    radarOpportunityDetailReceived: (state, action: PayloadAction<OpportunityResponseDto>) => {
      // Guards against a frame for a symbol the user has already navigated
      // away from arriving just after the switch (the server-side guard in
      // radar.gateway.ts covers the common case; this is the belt-and-braces
      // client-side one for whatever slips past it, e.g. a frame already in
      // flight over the wire at the moment of the switch).
      if (action.payload.underlyingSymbol !== state.watchedSymbol) {
        return;
      }
      state.opportunityDetail = action.payload;
    },
  },
});

export const {
  radarSocketConnected,
  radarSocketDisconnected,
  radarAlertReceived,
  radarAlertsHydrated,
  radarSummaryReceived,
  radarSymbolWatched,
  radarOpportunityDetailReceived,
} = radarSlice.actions;
export default radarSlice.reducer;
