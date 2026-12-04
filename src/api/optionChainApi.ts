import { baseApi } from "./baseApi";
import type { OptionChainResponseDto } from "./types";

export interface OptionChainParams {
  underlyingSymbol: string;
  expiry: string;
}

export const optionChainApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOptionChain: builder.query<OptionChainResponseDto, OptionChainParams>({
      query: (params) => ({ url: "/option-chain", params }),
    }),
    // Real, currently-listed expiry dates for an underlying - use this to
    // populate the expiry picker instead of a free-text/date-picker input,
    // since most calendar dates aren't valid expiries.
    getExpiries: builder.query<string[], string>({
      query: (underlyingSymbol) => ({ url: "/option-chain/expiries", params: { underlyingSymbol } }),
    }),
  }),
});

export const { useGetOptionChainQuery, useGetExpiriesQuery } = optionChainApi;
