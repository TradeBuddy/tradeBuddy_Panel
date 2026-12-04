import { baseApi } from "./baseApi";
import type { StrategyType, WatchlistItemDto } from "./types";

export const watchlistApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWatchlist: builder.query<WatchlistItemDto[], void>({
      query: () => "/watchlist",
      providesTags: ["Watchlist"],
    }),
    addToWatchlist: builder.mutation<WatchlistItemDto, { symbol: string; strategy?: StrategyType }>({
      query: (body) => ({ url: "/watchlist", method: "POST", body }),
      invalidatesTags: ["Watchlist"],
    }),
    removeFromWatchlist: builder.mutation<{ removed: boolean }, string>({
      query: (id) => ({ url: `/watchlist/${encodeURIComponent(id)}`, method: "DELETE" }),
      invalidatesTags: ["Watchlist"],
    }),
  }),
});

export const { useGetWatchlistQuery, useAddToWatchlistMutation, useRemoveFromWatchlistMutation } = watchlistApi;
