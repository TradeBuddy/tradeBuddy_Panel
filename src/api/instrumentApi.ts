import { baseApi } from "./baseApi";
import type { InstrumentDto, InstrumentType } from "./types";

export interface InstrumentSearchParams {
  symbol?: string;
  underlyingSymbol?: string;
  instrumentType?: InstrumentType;
}

export const instrumentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getInstrumentBySymbol: builder.query<InstrumentDto, string>({
      query: (symbol) => `/instruments/${encodeURIComponent(symbol)}`,
    }),
    searchInstruments: builder.query<InstrumentDto[], InstrumentSearchParams>({
      query: (params) => ({ url: "/instruments/search", params }),
    }),
  }),
});

export const { useGetInstrumentBySymbolQuery, useSearchInstrumentsQuery } = instrumentApi;
