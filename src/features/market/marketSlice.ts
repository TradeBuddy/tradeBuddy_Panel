import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { MarketTickWire } from "../../api/types";

interface MarketState {
  ticksByInstrumentKey: Record<string, MarketTickWire>;
  connected: boolean;
  /**
   * Whether the server says *this user's own* Upstox account is connected, as
   * last reported on the market socket. `null` = not told yet (socket still
   * connecting), which callers must treat as "unknown", not "no".
   */
  entitled: boolean | null;
  /** Wall-clock time the last tick frame arrived - "connected" isn't "live" unless this keeps moving. */
  lastTickAt: number | null;
  /**
   * The server's own read of its Upstox feed (feed-status frames, every few seconds): `stale` while the market is open
   * and the feed is down or its prices are older than the server's freshness limit. Null until the first frame.
   */
  serverFeed: ServerFeedStatus | null;
}

export interface ServerFeedStatus {
  connected: boolean;
  lastTickAgoMs: number | null;
  marketOpen: boolean;
  stale: boolean;
}

const initialState: MarketState = {
  ticksByInstrumentKey: {},
  connected: false,
  entitled: null,
  lastTickAt: null,
  serverFeed: null,
};

const marketSlice = createSlice({
  name: "market",
  initialState,
  reducers: {
    ticksReceived: (state, action: PayloadAction<MarketTickWire[]>) => {
      for (const tick of action.payload) {
        state.ticksByInstrumentKey[tick.instrumentKey] = tick;
      }
      if (action.payload.length) state.lastTickAt = Date.now();
    },
    // Losing access must also drop the prices already held here, or they'd
    // stay on screen (behind the connect popup) after a disconnect.
    liveAccessChanged: (state, action: PayloadAction<boolean>) => {
      state.entitled = action.payload;
      if (!action.payload) {
        state.ticksByInstrumentKey = {};
      }
    },
    socketConnected: (state) => {
      state.connected = true;
      // A fresh socket hasn't been told anything yet - don't carry over the
      // previous connection's (or previous user's) verdict.
      state.entitled = null;
    },
    socketDisconnected: (state) => {
      state.connected = false;
      state.serverFeed = null;
    },
    feedStatusReceived: (state, action: PayloadAction<ServerFeedStatus>) => {
      const { connected, lastTickAgoMs, marketOpen, stale } = action.payload;
      state.serverFeed = { connected: Boolean(connected), lastTickAgoMs: lastTickAgoMs ?? null, marketOpen: Boolean(marketOpen), stale: Boolean(stale) };
    },
  },
});

export const { ticksReceived, liveAccessChanged, socketConnected, socketDisconnected, feedStatusReceived } = marketSlice.actions;
export default marketSlice.reducer;
