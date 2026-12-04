import { baseApi } from "./baseApi";
import type { MarketSnapshotDto } from "./types";

export const marketApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Initial/fallback snapshot only - live updates flow through the
    // websocket (see features/market/useMarketSocket.ts), not polling.
    getMarketData: builder.query<MarketSnapshotDto, string>({
      query: (symbol) => `/market/${encodeURIComponent(symbol)}`,
    }),
    // One call for every tracked instrument (indices + watchlist equities) -
    // use this to render a stock watchlist/search instead of one query per symbol.
    getAllMarketData: builder.query<MarketSnapshotDto[], void>({
      query: () => "/market",
    }),
    // Indices only (NIFTY/BANKNIFTY/FINNIFTY/SENSEX/INDIA VIX) - use this for the
    // dashboard ticker strip instead of getAllMarketData, so no stock rows
    // are fetched/returned just to be thrown away.
    getDashboardMarketData: builder.query<MarketSnapshotDto[], void>({
      query: () => "/market/dashboard",
    }),
  }),
});

export const { useGetMarketDataQuery, useGetAllMarketDataQuery, useGetDashboardMarketDataQuery } = marketApi;
