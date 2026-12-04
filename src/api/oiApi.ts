import { baseApi } from "./baseApi";
import type { MarketRegimeOiDto, PeerGroupDto } from "./types";

export const oiApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Sector / index peers - lets the OI chain hop to related underlyings.
    getPeers: builder.query<PeerGroupDto, string>({
      query: (symbol) => `/instruments/${encodeURIComponent(symbol)}/peers`,
    }),
    // The radar's live OI read (buildup per contract, migration) for the nearest expiry.
    getOiAnalysis: builder.query<MarketRegimeOiDto, string>({
      query: (symbol) => `/market-regime/${encodeURIComponent(symbol)}`,
    }),
  }),
});

export const { useGetPeersQuery, useGetOiAnalysisQuery } = oiApi;
