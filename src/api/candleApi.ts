import { baseApi } from "./baseApi";
import type { CandleDto } from "./types";

export interface CandleParams {
  instrumentKey: string;
  interval: string;
  days?: number;
}

export const candleApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Backend always caps this at its own configured maximum (10 days by
    // default) regardless of `days` - up to ~2 years is retained
    // server-side for internal use, but never sent to the client.
    getCandles: builder.query<CandleDto[], CandleParams>({
      query: ({ instrumentKey, interval, days }) => ({
        url: "/candles",
        params: { instrument_key: instrumentKey, interval, days },
      }),
    }),
  }),
});

export const { useGetCandlesQuery } = candleApi;
