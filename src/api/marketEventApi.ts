import { baseApi } from "./baseApi";
import type { MarketEventDto } from "./types";

export const marketEventApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getUpcomingMarketEvents: builder.query<MarketEventDto[], { days?: number } | void>({
      query: (params) => ({ url: "/market-events", params: params ?? undefined }),
    }),
  }),
});

export const { useGetUpcomingMarketEventsQuery } = marketEventApi;
